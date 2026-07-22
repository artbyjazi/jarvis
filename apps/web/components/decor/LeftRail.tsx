'use client';

/**
 * Left rail — ambient decoration + a real clock. Everything except the clock is ornamental
 * and unlabeled (honesty rule): abstract rings and a slow signal bar, nothing that pretends
 * to report a real metric.
 */
import { useEffect, useState } from 'react';

export function LeftRail() {
  const [time, setTime] = useState<string>('--:--:--');

  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setTime(d.toLocaleTimeString('en-GB', { hour12: false }));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 28,
        padding: '24px 8px',
        color: 'var(--text-faint)',
      }}
    >
      {/* Real clock */}
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 15, color: 'var(--text-dim)', letterSpacing: '0.15em' }}>
          {time}
        </div>
        <div className="label" style={{ fontSize: 8, marginTop: 2 }}>
          local
        </div>
      </div>

      {/* Radar sweep (decorative) */}
      <div style={{ position: 'relative', width: 52, height: 52 }}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            background:
              'conic-gradient(from 0deg, transparent 0deg, rgba(0,229,255,0.28) 55deg, transparent 80deg)',
            animation: 'spin 3.5s linear infinite',
          }}
        />
        <svg
          width="52"
          height="52"
          viewBox="0 0 52 52"
          aria-hidden
          style={{ position: 'absolute', inset: 0 }}
        >
          <circle cx="26" cy="26" r="24" fill="none" stroke="var(--cyan-faint)" />
          <circle cx="26" cy="26" r="15" fill="none" stroke="var(--cyan-faint)" />
          <line x1="26" y1="2" x2="26" y2="50" stroke="var(--cyan-faint)" />
          <line x1="2" y1="26" x2="50" y2="26" stroke="var(--cyan-faint)" />
          <circle cx="26" cy="26" r="2" fill="var(--cyan-dim)" />
        </svg>
      </div>

      {/* Slow signal bars (decorative) */}
      <div style={{ display: 'flex', gap: 3, alignItems: 'flex-end', height: 40 }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            style={{
              width: 3,
              height: '100%',
              background: 'var(--cyan-dim)',
              opacity: 0.5,
              transformOrigin: 'bottom',
              animation: `bar 3.${i}s ease-in-out ${i * 0.2}s infinite alternate`,
            }}
          />
        ))}
      </div>

      <div
        aria-hidden
        style={{
          writingMode: 'vertical-rl',
          fontSize: 9,
          letterSpacing: '0.4em',
          color: 'var(--text-faint)',
          marginTop: 'auto',
        }}
      >
        JARVIS · LOCAL AGENT
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes bar { from { transform: scaleY(0.2); } to { transform: scaleY(0.9); } }
      `}</style>
    </div>
  );
}
