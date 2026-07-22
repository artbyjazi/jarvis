/**
 * Chrome connection via CDP.
 *
 * Connects Playwright to a SEPARATE, already-running Chrome (launched by scripts/launch-chrome)
 * over the DevTools protocol, and takes its EXISTING context so cookies/logins are live
 * (PRD §5). This is never the same Chrome that shows the dashboard.
 *
 * A singleton manager holds the connection, tracks tabs, and broadcasts browser.state so the
 * UI always reflects whether the agent has a browser and where it is.
 */
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { broadcast } from '../ws.ts';

class BrowserManager {
  private browser?: Browser;
  private context?: BrowserContext;
  private activeIndex = 0;
  connected = false;

  /** Connect if not already connected. Returns whether a live connection exists. */
  async ensureConnected(port: number): Promise<boolean> {
    if (this.connected && this.browser?.isConnected()) return true;
    return this.connect(port);
  }

  async connect(port: number): Promise<boolean> {
    try {
      const browser = await chromium.connectOverCDP(`http://localhost:${port}`, {
        timeout: 5000,
      });
      const context = browser.contexts()[0] ?? (await browser.newContext());
      if (context.pages().length === 0) await context.newPage();

      this.browser = browser;
      this.context = context;
      this.activeIndex = 0;
      this.connected = true;

      browser.on('disconnected', () => {
        this.connected = false;
        this.browser = undefined;
        this.context = undefined;
        broadcast({ type: 'browser.state', connected: false });
      });
      context.on('page', () => void this.emitState());

      await this.emitState();
      return true;
    } catch {
      this.connected = false;
      return false;
    }
  }

  private pages(): Page[] {
    return this.context?.pages() ?? [];
  }

  /** The active tab. */
  page(): Page | undefined {
    const pages = this.pages();
    if (pages.length === 0) return undefined;
    if (this.activeIndex >= pages.length) this.activeIndex = pages.length - 1;
    return pages[this.activeIndex];
  }

  async listTabs(): Promise<{ index: number; url: string; title: string; active: boolean }[]> {
    const pages = this.pages();
    const out = [];
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i]!;
      out.push({
        index: i,
        url: p.url(),
        title: await p.title().catch(() => ''),
        active: i === this.activeIndex,
      });
    }
    return out;
  }

  async newTab(url?: string): Promise<Page> {
    const ctx = this.context;
    if (!ctx) throw new Error('not connected');
    const page = await ctx.newPage();
    if (url) await page.goto(url, { waitUntil: 'domcontentloaded' });
    this.activeIndex = this.pages().indexOf(page);
    await this.emitState();
    return page;
  }

  async closeTab(index: number): Promise<void> {
    const pages = this.pages();
    const target = pages[index];
    if (target) await target.close();
    if (this.activeIndex >= this.pages().length) this.activeIndex = Math.max(0, this.pages().length - 1);
    await this.emitState();
  }

  async selectTab(index: number): Promise<void> {
    if (index >= 0 && index < this.pages().length) {
      this.activeIndex = index;
      await this.pages()[index]!.bringToFront().catch(() => {});
      await this.emitState();
    }
  }

  /** Broadcast the current browser state (connection + active tab url/title). */
  async emitState(): Promise<void> {
    const p = this.page();
    broadcast({
      type: 'browser.state',
      connected: this.connected,
      url: p?.url(),
      title: p ? await p.title().catch(() => undefined) : undefined,
    });
  }
}

export const browser = new BrowserManager();
