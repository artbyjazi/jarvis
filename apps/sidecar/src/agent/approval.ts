/**
 * Approval gate (PRD §6). requestApproval blocks the agent loop, emits approval.request to
 * the UI (which renders a modal over the orb), and resolves only when the user answers via an
 * approval.respond command. A safety timeout defaults to DENY so the loop can never hang
 * forever waiting on a human.
 */
import { broadcast } from '../ws.ts';

interface Pending {
  resolve: (approved: boolean) => void;
  timer: ReturnType<typeof setTimeout>;
}

const pending = new Map<string, Pending>();
let seq = 0;

const APPROVAL_TIMEOUT_MS = 5 * 60 * 1000;

export function requestApproval(description: string): Promise<boolean> {
  const id = `ap${seq++}`;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve(false); // default-deny on timeout
    }, APPROVAL_TIMEOUT_MS);
    pending.set(id, { resolve, timer });
    broadcast({ type: 'approval.request', id, description });
  });
}

/** Called by the WS command handler when the user answers the modal. */
export function resolveApproval(id: string, approved: boolean): void {
  const p = pending.get(id);
  if (!p) return;
  clearTimeout(p.timer);
  pending.delete(id);
  p.resolve(approved);
}
