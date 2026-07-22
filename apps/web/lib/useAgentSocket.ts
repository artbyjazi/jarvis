'use client';

/**
 * WebSocket client to the sidecar. Auto-reconnects with backoff and surfaces every
 * ServerEvent to the caller via `onEvent`. Returns the live connection status and a
 * typed `send` for issuing ClientCommands.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { SIDECAR_WS } from './env';
import type { ServerEvent, ClientCommand } from '@jarvis/shared';

export type SocketStatus = 'connecting' | 'connected' | 'disconnected';

export function useAgentSocket(onEvent: (event: ServerEvent) => void) {
  const [status, setStatus] = useState<SocketStatus>('connecting');
  const socketRef = useRef<WebSocket | null>(null);
  const onEventRef = useRef(onEvent);
  const retryRef = useRef(0);
  const closedRef = useRef(false);

  // Keep the latest callback without forcing the socket to re-open on every render.
  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    closedRef.current = false;
    let reconnectTimer: ReturnType<typeof setTimeout>;

    const connect = () => {
      setStatus('connecting');
      const ws = new WebSocket(SIDECAR_WS);
      socketRef.current = ws;

      ws.onopen = () => {
        retryRef.current = 0;
        setStatus('connected');
      };
      ws.onmessage = (msg) => {
        try {
          onEventRef.current(JSON.parse(msg.data) as ServerEvent);
        } catch {
          /* ignore malformed frames */
        }
      };
      ws.onclose = () => {
        setStatus('disconnected');
        if (closedRef.current) return;
        // Exponential backoff, capped at 5s.
        const delay = Math.min(5000, 500 * 2 ** retryRef.current);
        retryRef.current += 1;
        reconnectTimer = setTimeout(connect, delay);
      };
      ws.onerror = () => ws.close();
    };

    connect();

    return () => {
      closedRef.current = true;
      clearTimeout(reconnectTimer);
      socketRef.current?.close();
    };
  }, []);

  const send = useCallback((cmd: ClientCommand) => {
    const ws = socketRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(cmd));
    } else {
      console.warn('[ws] cannot send, socket not open:', cmd);
    }
  }, []);

  return { status, send };
}
