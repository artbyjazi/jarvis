'use client';

/**
 * Decorative background: corner brackets, faint circuit traces, and a slow sweep line.
 * Purely ambient (honesty rule §7): nothing here encodes real state. Motion is slow and
 * low-contrast so it never competes with real state changes.
 */
export function Background() {
  return (
    <div
      aria-hidden
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 0,
        overflow: 'hidden',
      }}
    >
      {/* Corner brackets */}
      {(
        [
          { top: 16, left: 16, bt: true, bl: true },
          { top: 16, right: 16, bt: true, br: true },
          { bottom: 16, left: 16, bb: true, bl: true },
          { bottom: 16, right: 16, bb: true, br: true },
        ] as const
      ).map((c, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            width: 26,
            height: 26,
            top: (c as any).top,
            bottom: (c as any).bottom,
            left: (c as any).left,
            right: (c as any).right,
            borderTop: (c as any).bt ? '1px solid var(--border-strong)' : undefined,
            borderBottom: (c as any).bb ? '1px solid var(--border-strong)' : undefined,
            borderLeft: (c as any).bl ? '1px solid var(--border-strong)' : undefined,
            borderRight: (c as any).br ? '1px solid var(--border-strong)' : undefined,
          }}
        />
      ))}

      {/* Faint circuit traces */}
      <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, opacity: 0.5 }}>
        <g stroke="var(--cyan-faint)" strokeWidth="1" fill="none">
          <path d="M0,120 H180 L220,160 H420" />
          <path d="M0,320 H90 L130,280 H260" />
          <path d="M100%,220 h-160 l-40,40 h-200" transform="translate(0,0)" />
        </g>
      </svg>

      {/* Slow vertical sweep — every few seconds, not constant (motion discipline) */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          width: 140,
          background:
            'linear-gradient(90deg, transparent, rgba(0,229,255,0.05), transparent)',
          animation: 'sweep 9s linear infinite',
        }}
      />
      <style>{`
        @keyframes sweep {
          0% { left: -140px; }
          60%, 100% { left: 100%; }
        }
      `}</style>
    </div>
  );
}
