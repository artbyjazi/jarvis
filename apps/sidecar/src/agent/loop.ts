/**
 * Agent loop entrypoint.
 *
 * M2: a canned responder that emits the real event sequence (agent.state → task.step →
 * answer) so the whole voice pipeline — ask_agent → WS 'ask' → here → 'answer' → spoken —
 * is exercised end-to-end. M3 replaces the body of `handleAsk` with the Anthropic tool-use
 * loop; the event contract and the two-channel (speech/render) answer stay identical.
 */
import { broadcast } from '../ws.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function handleAsk(query: string): Promise<void> {
  broadcast({ type: 'agent.state', state: 'thinking' });
  broadcast({ type: 'task.step', id: 'm2-1', label: 'receiving request', status: 'running' });
  await sleep(400);
  broadcast({ type: 'task.step', id: 'm2-1', label: 'receiving request', status: 'done' });

  const speech =
    "Voice link is live and I heard you. My reasoning core comes online in the next build step — for now this is a canned reply.";

  broadcast({
    type: 'answer',
    speech,
    render: {
      title: 'Voice pipeline · M2',
      markdown:
        'You said: **' +
        query.slice(0, 240) +
        '**\n\nThe full agent loop (Claude + tools) arrives in M3. This confirms the round-trip: ' +
        'voice → ask_agent → sidecar → answer → spoken.',
    },
  });

  broadcast({ type: 'agent.state', state: 'idle' });
}
