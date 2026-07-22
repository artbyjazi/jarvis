'use client';

/**
 * The agent orb. Canvas 2D (not SVG/DOM — see PRD §7 performance note). Five states, each
 * distinct at a glance:
 *   idle      slow breathing pulse, dim
 *   listening audio-reactive rings driven by mic amplitude
 *   thinking  rotating arc, no audio reaction
 *   acting    faster rotation + amber shift (browser work in progress)
 *   speaking  audio-reactive rings driven by output amplitude
 *
 * Amplitude is pulled each frame from `getAmplitude()` (0..1). In M1 there is no real audio
 * source, so when the callback is absent the orb synthesizes gentle motion to show the
 * reactive look. M2 passes a real Web-Audio analyser reading through the same prop.
 */
import { useEffect, useRef } from 'react';
import type { OrbState } from '@jarvis/shared';

const CYAN = { r: 0, g: 229, b: 255 };
const AMBER = { r: 255, g: 176, b: 32 };

function rgba(c: { r: number; g: number; b: number }, a: number) {
  return `rgba(${c.r},${c.g},${c.b},${a})`;
}

export function Orb({
  state,
  getAmplitude,
  size = 340,
}: {
  state: OrbState;
  getAmplitude?: () => number;
  size?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<OrbState>(state);
  const ampFnRef = useRef<(() => number) | undefined>(getAmplitude);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  useEffect(() => {
    ampFnRef.current = getAmplitude;
  }, [getAmplitude]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const cx = size / 2;
    const cy = size / 2;
    const baseR = size * 0.26;

    let raf = 0;
    let t = 0; // seconds-ish accumulator
    // Smoothed amplitude so the rings don't jitter frame-to-frame.
    let smoothAmp = 0;

    const draw = () => {
      t += 1 / 60;
      const s = stateRef.current;
      const audioReactive = s === 'listening' || s === 'speaking';

      // Resolve amplitude for this frame.
      let amp = 0;
      if (audioReactive) {
        const real = ampFnRef.current?.();
        amp =
          real != null && real > 0.001
            ? real
            : // Synthetic fallback (M1): layered sines → organic-looking motion.
              0.35 + 0.3 * (0.5 + 0.5 * Math.sin(t * 6)) * (0.6 + 0.4 * Math.sin(t * 2.3));
      }
      smoothAmp += (amp - smoothAmp) * 0.2;

      const accent = s === 'acting' ? AMBER : CYAN;
      const intensity =
        s === 'idle' ? 0.4 : s === 'thinking' ? 0.7 : s === 'acting' ? 0.9 : 0.85;

      ctx.clearRect(0, 0, size, size);

      // --- Ambient outer glow ---------------------------------------------
      const glow = ctx.createRadialGradient(cx, cy, baseR * 0.3, cx, cy, baseR * 2.4);
      glow.addColorStop(0, rgba(accent, 0.12 * intensity));
      glow.addColorStop(1, rgba(accent, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);

      // --- Breathing core -------------------------------------------------
      const breathe = s === 'idle' ? 1 + 0.04 * Math.sin(t * 1.6) : 1;
      const coreR = baseR * 0.5 * breathe * (1 + smoothAmp * 0.12);
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
      core.addColorStop(0, rgba(accent, 0.5 * intensity));
      core.addColorStop(0.6, rgba(accent, 0.14 * intensity));
      core.addColorStop(1, rgba(accent, 0));
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();

      // --- Concentric static rings ---------------------------------------
      for (let i = 0; i < 3; i++) {
        const r = baseR * (0.7 + i * 0.22);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(accent, 0.06 + 0.04 * i);
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // --- State-specific motion -----------------------------------------
      if (s === 'thinking' || s === 'acting') {
        const speed = s === 'acting' ? 2.4 : 1.1;
        const ang = t * speed;
        // Two rotating arc segments with gaps.
        for (let k = 0; k < 2; k++) {
          const dir = k === 0 ? 1 : -1;
          const r = baseR * (1.0 + k * 0.16);
          ctx.beginPath();
          ctx.arc(cx, cy, r, ang * dir, ang * dir + Math.PI * 0.7);
          ctx.strokeStyle = rgba(accent, 0.55 * intensity);
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      if (audioReactive) {
        // Audio-reactive rings: radius + opacity ride the amplitude.
        const rings = 4;
        for (let i = 0; i < rings; i++) {
          const phase = i / rings;
          const r =
            baseR * (0.85 + phase * 0.5) + smoothAmp * baseR * (0.35 + phase * 0.5);
          const a = (0.4 - phase * 0.25) * (0.5 + smoothAmp);
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.strokeStyle = rgba(accent, Math.max(0, a));
          ctx.lineWidth = s === 'speaking' ? 2 : 1.5;
          ctx.stroke();
        }
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size, display: 'block' }}
      aria-label={`agent orb: ${state}`}
    />
  );
}
