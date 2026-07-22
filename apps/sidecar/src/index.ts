/**
 * Sidecar entrypoint (localhost:8787).
 *
 * Owns everything stateful and long-lived: config/secrets, the agent loop, the browser
 * connection, and the WebSocket hub to the UI. Kept as a plain long-running Node process
 * (not Next.js route handlers) precisely because those are request-scoped and would fight
 * hot reload for a stateful browser session (PRD §2).
 */
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { configRouter } from './routes/config.ts';
import { statusRouter } from './routes/status.ts';
import { voiceRouter } from './routes/voice.ts';
import { browserRouter } from './routes/browser.ts';
import { attachWebSocket, setHelloState, onCommand, broadcast } from './ws.ts';
import { handleAsk } from './agent/loop.ts';
import { resolveApproval } from './agent/approval.ts';
import { browser } from './browser/cdp.ts';
import { getConfig } from './config.ts';

const PORT = Number(process.env.SIDECAR_PORT ?? 8787);
const WEB_ORIGIN = process.env.WEB_ORIGIN ?? 'http://localhost:3000';

const app = express();
app.use(cors({ origin: WEB_ORIGIN }));
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api', configRouter);
app.use('/api', statusRouter);
app.use('/api', voiceRouter);
app.use('/api', browserRouter);

const server = http.createServer(app);

// A freshly-connected UI learns the current browser state from the hello event.
setHelloState(() => ({ browserConnected: browser.connected }));

attachWebSocket(server);

// Route UI commands into the agent loop.
onCommand((cmd) => {
  if (cmd.type === 'ask') {
    handleAsk(cmd.query).catch((err) => {
      console.error('[agent] handleAsk failed:', err);
      broadcast({ type: 'error', message: String(err) });
      broadcast({ type: 'agent.state', state: 'idle' });
    });
  } else if (cmd.type === 'approval.respond') {
    resolveApproval(cmd.id, cmd.approved);
  }
  // 'abort' is a Phase-1 stretch; the 25-iteration cap bounds runaway loops for now.
});

server.listen(PORT, () => {
  console.log(`[sidecar] HTTP + WS listening on http://localhost:${PORT}`);
  console.log(`[sidecar] CORS origin: ${WEB_ORIGIN}`);

  // Best-effort: attach to an already-running agent Chrome. Silent if none is up.
  browser
    .ensureConnected(getConfig().chromeDebugPort)
    .then((ok) => console.log(`[browser] initial CDP connect: ${ok ? 'connected' : 'not running'}`));
});
