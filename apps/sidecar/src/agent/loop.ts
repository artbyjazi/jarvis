/**
 * Agent loop — the standard Anthropic tool-use loop (PRD §4).
 *
 * 1. Receive the query from ask_agent.
 * 2. Call Claude with the tool registry + conversation so far.
 * 3. Execute any tool_use blocks, append tool_result, loop.
 * 4. When Claude calls present_result (or answers in plain text), emit the answer and stop.
 * 5. Emit events to the UI at every step.
 *
 * Capped at MAX_ITERATIONS to prevent runaway sessions. Model is read from config so it can
 * be switched (cost-conscious default: claude-sonnet-5). `thinking`, sampling params, and
 * output_config are deliberately omitted — they have model-specific 400s, and omitting keeps
 * the loop valid across whatever model is configured.
 */
import Anthropic from '@anthropic-ai/sdk';
import { broadcast } from '../ws.ts';
import { getConfig } from '../config.ts';
import { SYSTEM_PROMPT } from './prompt.ts';
import { TOOLS, runHttpRequest, type PresentResult } from './tools.ts';
import { BROWSER_TOOLS, runBrowserTool, isBrowserTool } from '../browser/actions.ts';
import { requestApproval } from './approval.ts';
import { logAction } from '../safety/actionlog.ts';
import type { RenderPayload } from '@jarvis/shared';

const ALL_TOOLS = [...TOOLS, ...BROWSER_TOOLS];

const MAX_ITERATIONS = 25;
const MAX_TOKENS = 8192;

let stepSeq = 0;

export async function handleAsk(query: string): Promise<void> {
  const cfg = getConfig();
  if (!cfg.anthropicApiKey) {
    broadcast({ type: 'error', message: 'Anthropic API key not configured' });
    broadcast({
      type: 'answer',
      speech: "I can't think yet — my Anthropic key isn't set. Add it in settings.",
    });
    return;
  }

  const client = new Anthropic({ apiKey: cfg.anthropicApiKey });

  // Fold the user's own context into the system prompt so Claude knows about them and their
  // systems (who they are, preferences, accounts, quirks). Wrapped so it reads as data.
  const system = cfg.userContext.trim()
    ? `${SYSTEM_PROMPT}\n\n<user_context>\n${cfg.userContext.trim()}\n</user_context>`
    : SYSTEM_PROMPT;

  const messages: Anthropic.MessageParam[] = [{ role: 'user', content: query }];

  broadcast({ type: 'agent.state', state: 'thinking' });

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    let response: Anthropic.Message;
    try {
      response = await createMessage(
        client,
        {
          model: cfg.anthropicModel,
          max_tokens: MAX_TOKENS,
          system,
          tools: ALL_TOOLS,
          messages,
        },
        cfg.mcpServers,
      );
    } catch (err) {
      broadcast({ type: 'error', message: `Claude request failed: ${String(err)}` });
      broadcast({ type: 'answer', speech: 'Something went wrong while I was thinking.' });
      broadcast({ type: 'agent.state', state: 'idle' });
      return;
    }

    // Server-side tool loops (MCP connector) can pause mid-turn; resume by re-sending.
    if (response.stop_reason === 'pause_turn') {
      messages.push({ role: 'assistant', content: response.content });
      continue;
    }

    const toolUses = response.content.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use',
    );

    // Terminal: Claude called present_result.
    const present = toolUses.find((t) => t.name === 'present_result');
    if (present) {
      const result = parsePresentResult(present.input);
      logAction({ tool: 'present_result', args: { speech: result.speech }, result: 'presented' });
      broadcast({ type: 'agent.state', state: 'idle' });
      broadcast({ type: 'answer', speech: result.speech, render: result.render });
      return;
    }

    // No tools → Claude answered in plain text. Use it as the spoken answer.
    if (toolUses.length === 0) {
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map((b) => b.text)
        .join(' ')
        .trim();
      broadcast({ type: 'agent.state', state: 'idle' });
      broadcast({
        type: 'answer',
        speech: text || "I don't have an answer for that.",
      });
      return;
    }

    // Execute tool calls and gather results.
    messages.push({ role: 'assistant', content: response.content });
    const toolResults: Anthropic.ToolResultBlockParam[] = [];

    for (const tool of toolUses) {
      if (tool.name === 'http_request') {
        const input = tool.input as {
          method: string;
          url: string;
          headers?: Record<string, string>;
          body?: string;
        };
        const stepId = `s${stepSeq++}`;
        const label = `${input.method} ${hostOf(input.url)}`;
        broadcast({ type: 'task.step', id: stepId, label, status: 'running' });
        const out = await runHttpRequest(input);
        broadcast({
          type: 'task.step',
          id: stepId,
          label,
          status: out.startsWith('Error') ? 'failed' : 'done',
        });
        logAction({ tool: 'http_request', args: input, result: out });
        toolResults.push({ type: 'tool_result', tool_use_id: tool.id, content: out });
      } else if (tool.name === 'request_approval') {
        const desc =
          typeof (tool.input as Record<string, unknown>)?.action_description === 'string'
            ? String((tool.input as Record<string, unknown>).action_description)
            : 'an action';
        const stepId = `s${stepSeq++}`;
        broadcast({ type: 'task.step', id: stepId, label: 'awaiting approval', status: 'running' });
        const approved = await requestApproval(desc);
        broadcast({
          type: 'task.step',
          id: stepId,
          label: approved ? 'approved' : 'denied',
          status: approved ? 'done' : 'failed',
        });
        const content = approved
          ? 'APPROVED — you may proceed.'
          : 'DENIED — do not proceed with this action.';
        logAction({ tool: 'request_approval', args: tool.input, result: content, approved });
        toolResults.push({ type: 'tool_result', tool_use_id: tool.id, content });
      } else if (isBrowserTool(tool.name)) {
        // Browser work → 'acting' state (accent shift in the orb).
        broadcast({ type: 'agent.state', state: 'acting' });
        const stepId = `s${stepSeq++}`;
        const label = browserLabel(tool.name, tool.input);
        broadcast({ type: 'task.step', id: stepId, label, status: 'running' });
        const result = await runBrowserTool(tool.name, (tool.input ?? {}) as Record<string, unknown>);
        broadcast({
          type: 'task.step',
          id: stepId,
          label,
          status: result.isError ? 'failed' : 'done',
        });
        broadcast({ type: 'agent.state', state: 'thinking' });
        logAction({
          tool: tool.name,
          args: tool.input,
          result: typeof result.content === 'string' ? result.content : '[image/blocks]',
          approved: result.approved,
        });
        toolResults.push({
          type: 'tool_result',
          tool_use_id: tool.id,
          content: result.content,
          is_error: result.isError,
        });
      } else {
        toolResults.push({
          type: 'tool_result',
          tool_use_id: tool.id,
          content: `Unknown tool "${tool.name}".`,
          is_error: true,
        });
      }
    }

    messages.push({ role: 'user', content: toolResults });
  }

  // Cap hit.
  broadcast({ type: 'task.aborted', reason: 'reached 25-step limit' });
  broadcast({ type: 'agent.state', state: 'idle' });
  broadcast({
    type: 'answer',
    speech: "I hit my step limit before finishing. Try narrowing the request.",
  });
}

/**
 * Call Claude. When the user has configured MCP servers, use the beta MCP connector so Claude
 * can reach their remote MCP tools (Notion, Linear, their own data, …) — executed server-side
 * by Anthropic. Otherwise use the plain Messages API.
 */
async function createMessage(
  client: Anthropic,
  base: Anthropic.MessageCreateParamsNonStreaming,
  mcpServers: { name: string; url: string; authToken: string }[],
): Promise<Anthropic.Message> {
  if (mcpServers.length === 0) {
    return client.messages.create(base);
  }
  const params = {
    ...base,
    tools: [
      ...(base.tools ?? []),
      ...mcpServers.map((s) => ({ type: 'mcp_toolset', mcp_server_name: s.name })),
    ],
    mcp_servers: mcpServers.map((s) => ({
      type: 'url',
      url: s.url,
      name: s.name,
      ...(s.authToken ? { authorization_token: s.authToken } : {}),
    })),
    betas: ['mcp-client-2025-11-20'],
  };
  // Beta params/response are structurally compatible with the non-beta types we use downstream.
  return (await client.beta.messages.create(params as never)) as unknown as Anthropic.Message;
}

function parsePresentResult(input: unknown): PresentResult {
  const obj = (input ?? {}) as Record<string, unknown>;
  const speech = typeof obj.speech === 'string' ? obj.speech : 'Done.';
  const render = obj.render && typeof obj.render === 'object'
    ? (obj.render as RenderPayload)
    : undefined;
  return { speech, render };
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url.slice(0, 40);
  }
}

/** Short human label for a browser tool step, shown in the task strip. */
function browserLabel(name: string, input: unknown): string {
  const obj = (input ?? {}) as Record<string, unknown>;
  const verb = name.replace('browser_', '');
  if (name === 'browser_navigate' && typeof obj.url === 'string') {
    return `navigate ${hostOf(obj.url)}`;
  }
  if (name === 'browser_tabs' && typeof obj.action === 'string') {
    return `tabs ${obj.action}`;
  }
  return verb;
}
