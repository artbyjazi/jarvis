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
import { attachWebSocket, setHelloState } from './ws.ts';

const PORT = Number(process.env.SIDECAR_PORT ?? 8787);
const WEB_ORIGIN = process.env.WEB_ORIGIN ?? 'http://localhost:3000';

const app = express();
app.use(cors({ origin: WEB_ORIGIN }));
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api', configRouter);
app.use('/api', statusRouter);

const server = http.createServer(app);

// The browser connection is wired up in M4; until then the UI simply shows "disconnected".
setHelloState(() => ({ browserConnected: false }));

attachWebSocket(server);

server.listen(PORT, () => {
  console.log(`[sidecar] HTTP + WS listening on http://localhost:${PORT}`);
  console.log(`[sidecar] CORS origin: ${WEB_ORIGIN}`);
});
