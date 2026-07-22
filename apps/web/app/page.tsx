'use client';

/**
 * M0 placeholder home. Proves the WS round-trip to the sidecar is live.
 * Replaced by the full HUD composition in M1.
 */
import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useAgentSocket } from '@/lib/useAgentSocket';
import type { ServerEvent } from '@jarvis/shared';

export default function Home() {
  const [lastEvent, setLastEvent] = useState<ServerEvent | null>(null);
  const onEvent = useCallback((e: ServerEvent) => setLastEvent(e), []);
  const { status } = useAgentSocket(onEvent);

  const dotClass =
    status === 'connected' ? 'ok' : status === 'connecting' ? 'warn' : 'bad';

  return (
    <main
      style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 24,
      }}
    >
      <h1
        style={{
          fontSize: 64,
          letterSpacing: '0.4em',
          margin: 0,
          color: 'var(--cyan)',
          textShadow: '0 0 24px var(--cyan-glow)',
        }}
      >
        JARVIS
      </h1>

      <div className="panel" style={{ padding: '16px 24px', minWidth: 320 }}>
        <div
          style={{ display: 'flex', alignItems: 'center', gap: 10 }}
        >
          <span className={`dot ${dotClass}`} />
          <span className="label">sidecar link</span>
          <span style={{ marginLeft: 'auto', color: 'var(--text)' }}>
            {status}
          </span>
        </div>
        {lastEvent && (
          <div
            style={{
              marginTop: 12,
              fontSize: 11,
              color: 'var(--text-dim)',
            }}
          >
            last event: {lastEvent.type}
          </div>
        )}
      </div>

      <Link href="/settings" className="label" style={{ letterSpacing: '0.22em' }}>
        → settings
      </Link>
    </main>
  );
}
