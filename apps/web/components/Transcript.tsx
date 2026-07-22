'use client';

/** What the agent heard/said. Fed by the voice layer's transcripts (tentative + final). */
import { useEffect, useRef } from 'react';
import { useHud } from '@/lib/hud';

export function Transcript() {
  const { state } = useHud();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [state.transcript]);

  return (
    <div className="panel" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
        <span className="label">transcript</span>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: 14, display: 'grid', gap: 10 }}>
        {state.transcript.length === 0 && (
          <span style={{ color: 'var(--text-faint)', fontSize: 12 }}>
            — nothing heard yet —
          </span>
        )}
        {state.transcript.map((line) => (
          <div key={line.id} style={{ display: 'grid', gap: 3 }}>
            <span
              className="label"
              style={{
                color: line.role === 'user' ? 'var(--cyan-dim)' : 'var(--text-dim)',
                fontSize: 9,
              }}
            >
              {line.role === 'user' ? 'you' : 'jarvis'}
            </span>
            <span
              style={{
                fontSize: 13,
                lineHeight: 1.5,
                color: line.final ? 'var(--text)' : 'var(--text-dim)',
                fontStyle: line.final ? 'normal' : 'italic',
              }}
            >
              {line.text}
            </span>
          </div>
        ))}
        <div ref={endRef} />
      </div>
    </div>
  );
}
