/**
 * Browser tools (read-only subset for M4): navigate, snapshot, scroll, screenshot, tabs,
 * wait_for. Write tools (click/type/forms) arrive in M5.
 *
 * Perception priority (PRD §4): browser_snapshot is the primary channel — the accessibility
 * tree is compact, cheap, and gives Claude stable element refs ([ref=e2]) it can act on later.
 * browser_screenshot is the slow, token-heavy fallback. This is stated in the tool
 * descriptions so the model doesn't reach for screenshots by default.
 */
import type Anthropic from '@anthropic-ai/sdk';
import { getConfig } from '../config.ts';
import { browser } from './cdp.ts';
import { isAllowlisted } from '../safety/allowlist.ts';
import { requestApproval } from '../agent/approval.ts';

export const BROWSER_TOOLS: Anthropic.Tool[] = [
  {
    name: 'browser_navigate',
    description: 'Navigate the agent browser to a URL.',
    input_schema: {
      type: 'object',
      properties: { url: { type: 'string' } },
      required: ['url'],
    },
  },
  {
    name: 'browser_snapshot',
    description:
      'PRIMARY way to see the page: returns a compact accessibility tree of the current tab with stable element refs like [ref=e2]. Cheap and fast — always try this before browser_screenshot. Refs are only valid until the next navigation or snapshot.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'browser_scroll',
    description: 'Scroll the current tab.',
    input_schema: {
      type: 'object',
      properties: {
        direction: { type: 'string', enum: ['up', 'down', 'left', 'right'] },
        amount: { type: 'number', description: 'Pixels to scroll (default 600).' },
      },
      required: ['direction'],
    },
  },
  {
    name: 'browser_screenshot',
    description:
      'FALLBACK perception only — slow and token-heavy. Use only when the accessibility tree is insufficient (canvas, images, visual-layout questions). Prefer browser_snapshot.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'browser_tabs',
    description: 'Manage tabs: list, open (url), close (index), or select (index).',
    input_schema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'open', 'close', 'select'] },
        index: { type: 'number' },
        url: { type: 'string' },
      },
      required: ['action'],
    },
  },
  {
    name: 'browser_wait_for',
    description:
      'Wait for text to appear on the page, or for a fixed number of milliseconds if no text is given.',
    input_schema: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        timeout: { type: 'number', description: 'Milliseconds (default 5000).' },
      },
    },
  },
  {
    name: 'browser_click',
    description:
      'Click an element by its ref (from the latest browser_snapshot, e.g. "e6"). For irreversible clicks (pay, send, delete, publish), call request_approval first.',
    input_schema: {
      type: 'object',
      properties: { ref: { type: 'string', description: 'Element ref like "e6".' } },
      required: ['ref'],
    },
  },
  {
    name: 'browser_type',
    description:
      'Type text into an element by its ref (from the latest browser_snapshot). Set submit=true to press Enter after. Submitting a form on a domain that is not allowlisted requires user approval.',
    input_schema: {
      type: 'object',
      properties: {
        ref: { type: 'string' },
        text: { type: 'string' },
        submit: { type: 'boolean', description: 'Press Enter after typing (submit).' },
      },
      required: ['ref', 'text'],
    },
  },
];

export interface BrowserToolResult {
  content: string | Array<Anthropic.TextBlockParam | Anthropic.ImageBlockParam>;
  isError?: boolean;
  /** Set when the action passed through the approval gate. */
  approved?: boolean;
}

const NOT_RUNNING =
  "Chrome isn't running for the agent. Tell the user to launch it (there's a button on screen), then try again.";

/** Execute a browser tool by name. Ensures the CDP connection first. */
export async function runBrowserTool(
  name: string,
  input: Record<string, unknown>,
): Promise<BrowserToolResult> {
  const port = getConfig().chromeDebugPort;
  const ok = await browser.ensureConnected(port);
  if (!ok) return { content: NOT_RUNNING, isError: true };

  const page = browser.page();
  if (!page && name !== 'browser_tabs') {
    return { content: 'No active tab.', isError: true };
  }

  try {
    switch (name) {
      case 'browser_navigate': {
        await page!.goto(String(input.url), {
          waitUntil: 'domcontentloaded',
          timeout: 30_000,
        });
        await browser.emitState();
        const title = await page!.title().catch(() => '');
        return { content: `Navigated. Title: "${title}". Call browser_snapshot to see the page.` };
      }

      case 'browser_snapshot': {
        const tree = await page!.locator('body').ariaSnapshot({ mode: 'ai' });
        const title = await page!.title().catch(() => '');
        return { content: `URL: ${page!.url()}\nTitle: ${title}\n\n${tree}` };
      }

      case 'browser_scroll': {
        const amount = typeof input.amount === 'number' ? input.amount : 600;
        const [dx, dy] = deltas(String(input.direction), amount);
        await page!.mouse.wheel(dx, dy);
        return { content: `Scrolled ${input.direction} by ${amount}px.` };
      }

      case 'browser_screenshot': {
        const buf = await page!.screenshot({ type: 'png' });
        return {
          content: [
            { type: 'text', text: `Screenshot of ${page!.url()}` },
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: 'image/png',
                data: buf.toString('base64'),
              },
            },
          ],
        };
      }

      case 'browser_tabs': {
        const action = String(input.action);
        if (action === 'list') {
          const tabs = await browser.listTabs();
          return { content: JSON.stringify(tabs, null, 2) };
        }
        if (action === 'open') {
          await browser.newTab(input.url ? String(input.url) : undefined);
          return { content: 'Opened tab.' };
        }
        if (action === 'close') {
          await browser.closeTab(Number(input.index));
          return { content: 'Closed tab.' };
        }
        if (action === 'select') {
          await browser.selectTab(Number(input.index));
          return { content: 'Selected tab.' };
        }
        return { content: `Unknown tabs action "${action}".`, isError: true };
      }

      case 'browser_wait_for': {
        const timeout = typeof input.timeout === 'number' ? input.timeout : 5000;
        if (typeof input.text === 'string' && input.text) {
          await page!.getByText(input.text).first().waitFor({ timeout });
          return { content: `Found text "${input.text}".` };
        }
        await page!.waitForTimeout(timeout);
        return { content: `Waited ${timeout}ms.` };
      }

      case 'browser_click': {
        const ref = String(input.ref);
        await page!.locator(`aria-ref=${ref}`).click({ timeout: 10_000 });
        await browser.emitState();
        return { content: `Clicked ${ref}.` };
      }

      case 'browser_type': {
        const ref = String(input.ref);
        const text = String(input.text ?? '');
        const submit = input.submit === true;

        // Safety gate: submitting a form on a non-allowlisted domain needs approval.
        if (submit && !isAllowlisted(page!.url())) {
          const approved = await requestApproval(
            `Submit a form on ${hostOf(page!.url())} — type "${text.slice(0, 60)}" and press Enter?`,
          );
          if (!approved) {
            return { content: 'User denied the form submission.', isError: true, approved: false };
          }
          const loc = page!.locator(`aria-ref=${ref}`);
          await loc.fill(text, { timeout: 10_000 });
          await loc.press('Enter');
          await browser.emitState();
          return { content: `Typed and submitted in ${ref} (approved).`, approved: true };
        }

        const loc = page!.locator(`aria-ref=${ref}`);
        await loc.fill(text, { timeout: 10_000 });
        if (submit) await loc.press('Enter');
        await browser.emitState();
        return { content: submit ? `Typed and submitted in ${ref}.` : `Typed into ${ref}.` };
      }

      default:
        return { content: `Unknown browser tool "${name}".`, isError: true };
    }
  } catch (err) {
    return { content: `Browser tool "${name}" failed: ${String(err)}`, isError: true };
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url.slice(0, 40);
  }
}

function deltas(direction: string, amount: number): [number, number] {
  switch (direction) {
    case 'up':
      return [0, -amount];
    case 'down':
      return [0, amount];
    case 'left':
      return [-amount, 0];
    case 'right':
      return [amount, 0];
    default:
      return [0, amount];
  }
}

/** Whether a tool name belongs to the browser toolset. */
export function isBrowserTool(name: string): boolean {
  return BROWSER_TOOLS.some((t) => t.name === name);
}
