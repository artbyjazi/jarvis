'use client';

/**
 * Decorative background: circuit traces with traveling data-packets, corner crosshairs, a
 * drifting aurora, and a slow sweep line. Purely ambient (honesty rule §7) — nothing here
 * encodes real state. Motion stays slow and low-contrast so it never competes with the orb.
 */

const TRACES = [
  'M-20,140 H180 L220,180 H520 L560,140 H900',
  'M-20,360 H90 L140,310 H320 L360,350 H640',
  'M-20,560 H260 L300,520 H540',
  'M1500,220 H1240 L1200,260 H960 L920,220 H620',
  'M1500,460 H1300 L1260,420 H1040',
];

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
      {/* Drifting aurora blob */}
      <div
        style={{
          position: 'absolute',
          top: '40%',
          left: '38%',
          width: 700,
          height: 700,
          transform: 'translate(-50%, -50%)',
          background:
            'radial-gradient(circle, rgba(0,229,255,0.06) 0%, rgba(0,229,255,0.02) 40%, transparent 70%)',
          animation: 'drift 24s ease-in-out infinite',
        }}
      />

      {/* Circuit traces + traveling data-packets */}
      <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
        <g stroke="var(--cyan-faint)" strokeWidth="1" fill="none">
          {TRACES.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        {TRACES.map((d, i) => (
          <circle key={i} r={2.2} fill="var(--cyan)" opacity={0.7}>
            <animateMotion
              dur={`${6 + i * 1.7}s`}
              begin={`${i * 0.9}s`}
              repeatCount="indefinite"
              path={d}
              keyPoints="0;1"
              keyTimes="0;1"
              calcMode="linear"
            />
            <animate
              attributeName="opacity"
              values="0;0.9;0.9;0"
              dur={`${6 + i * 1.7}s`}
              begin={`${i * 0.9}s`}
              repeatCount="indefinite"
            />
          </circle>
        ))}
      </svg>

      {/* Corner crosshairs */}
      {(
        [
          { top: 12, left: 12 },
          { top: 12, right: 12 },
          { bottom: 12, left: 12 },
          { bottom: 12, right: 12 },
        ] as const
      ).map((pos, i) => (
        <div
          key={i}
          style={{ position: 'absolute', width: 30, height: 30, ...(pos as object) }}
        >
          <div
            style={{
              position: 'absolute',
              top: 14,
              left: 0,
              right: 0,
              height: 1,
              background: 'var(--border-strong)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              left: 14,
              top: 0,
              bottom: 0,
              width: 1,
              background: 'var(--border-strong)',
            }}
          />
        </div>
      ))}

      {/* Slow vertical sweep */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          width: 160,
          background:
            'linear-gradient(90deg, transparent, rgba(0,229,255,0.045), transparent)',
          animation: 'sweep 11s linear infinite',
        }}
      />

      {/* Vignette to focus the eye toward the centre */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse at center, transparent 55%, rgba(2,6,10,0.55) 100%)',
        }}
      />

      <style>{`
        @keyframes sweep {
          0% { left: -160px; }
          60%, 100% { left: 100%; }
        }
        @keyframes drift {
          0%, 100% { transform: translate(-50%, -50%) scale(1); opacity: 0.9; }
          50% { transform: translate(-42%, -55%) scale(1.15); opacity: 1; }
        }
      `}</style>
    </div>
  );
}
