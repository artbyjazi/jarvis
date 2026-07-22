/**
 * Typed WebSocket hub.
 *
 * - `broadcast(event)` pushes a ServerEvent to every connected UI client.
 * - `onCommand(handler)` registers a listener for ClientCommands coming from the UI.
 *
 * The rest of the sidecar (agent loop, browser layer) talks to the UI exclusively through
 * `broadcast`, so there is one narrow, typed seam between backend logic and the interface.
 */
import type { Server } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import type { ServerEvent, ClientCommand } from '@jarvis/shared';

type CommandHandler = (cmd: ClientCommand, socket: WebSocket) => void;

let wss: WebSocketServer | null = null;
const commandHandlers = new Set<CommandHandler>();

/** State getter used to populate the initial `hello` event on each new connection. */
let helloState: () => { browserConnected: boolean } = () => ({
  browserConnected: false,
});

export function setHelloState(fn: () => { browserConnected: boolean }): void {
  helloState = fn;
}

export function attachWebSocket(server: Server): void {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket) => {
    // Greet the freshly-connected UI with current state so it can render immediately.
    send(socket, { type: 'hello', ...helloState() });

    socket.on('message', (data) => {
      let cmd: ClientCommand;
      try {
        cmd = JSON.parse(data.toString());
      } catch {
        send(socket, { type: 'error', message: 'Malformed command JSON' });
        return;
      }
      for (const handler of commandHandlers) handler(cmd, socket);
    });

    socket.on('error', (err) => console.error('[ws] socket error:', err));
  });

  console.log('[ws] WebSocket server listening on /ws');
}

function send(socket: WebSocket, event: ServerEvent): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(event));
  }
}

/** Push an event to every connected UI client. */
export function broadcast(event: ServerEvent): void {
  if (!wss) return;
  const payload = JSON.stringify(event);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(payload);
  }
}

/** Register a handler for commands sent by the UI. Returns an unsubscribe fn. */
export function onCommand(handler: CommandHandler): () => void {
  commandHandlers.add(handler);
  return () => commandHandlers.delete(handler);
}
