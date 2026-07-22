/**
 * Append-only action log (PRD §6). Every tool call is recorded as one JSON line:
 * timestamp, tool, arguments, a result summary, and whether it was gated by approval.
 * When the agent does something unexpected, this is where you see what it did.
 *
 * Written to ~/.jarvis/action-log/actions-YYYY-MM-DD.jsonl (gitignored).
 */
import { homedir } from 'node:os';
import { join } from 'node:path';
import { mkdirSync, appendFileSync } from 'node:fs';

const DIR = join(homedir(), '.jarvis', 'action-log');

export interface ActionLogEntry {
  tool: string;
  args: unknown;
  result: string;
  approved?: boolean;
}

export function logAction(entry: ActionLogEntry): void {
  try {
    mkdirSync(DIR, { recursive: true });
    const now = new Date();
    const line =
      JSON.stringify({
        ts: now.toISOString(),
        tool: entry.tool,
        args: entry.args,
        result: entry.result.slice(0, 500),
        ...(entry.approved !== undefined ? { approved: entry.approved } : {}),
      }) + '\n';
    appendFileSync(join(DIR, `actions-${now.toISOString().slice(0, 10)}.jsonl`), line);
  } catch (err) {
    console.error('[actionlog] failed to write:', err);
  }
}
