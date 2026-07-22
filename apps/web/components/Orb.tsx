'use client';

/**
 * The agent orb — the HUD centerpiece. Canvas 2D. Five states, each distinct at a glance:
 *   idle      slow breathing, drifting particle halo, dim
 *   listening audio-reactive rings + particle bloom driven by mic amplitude
 *   thinking  rotating radar sweep + counter-spinning arcs
 *   acting    faster sweep + amber shift (browser work in progress)
 *   speaking  audio-reactive rings driven by output amplitude
 *
 * Amplitude is pulled each frame from getAmplitude() (0..1). With no real audio source (M1)
 * the orb synthesizes gentle motion; M2 feeds a real analyser reading through the same prop.
 */
import { useEffect, useRef } from 'react';
import type { OrbState } from '@jarvis/shared';

const CYAN = { r: 0, g: 229, b: 255 };
const AMBER = { r: 255, g: 176, b: 32 };
const PARTICLES = 32;

function rgba(c: { r: number; g: number; b: number }, a: number) {
  return `rgba(${c.r},${c.g},${c.b},${a})`;
}

export function Orb({
  state,
  getAmplitude,
  size = 360,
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
    const baseR = size * 0.2;

    let raf = 0;
    let t = 0;
    let rot = 0;
    let smoothAmp = 0;

    // Pre-seed per-particle phase offsets so the halo looks organic, not lockstep.
    const phase = Array.from({ length: PARTICLES }, (_, i) => (i * 2.399963) % (Math.PI * 2));

    const draw = () => {
      t += 1 / 60;
      const s = stateRef.current;
      const audioReactive = s === 'listening' || s === 'speaking';

      let amp = 0;
      if (audioReactive) {
        const real = ampFnRef.current?.();
        amp =
          real != null && real > 0.001
            ? real
            : 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(t * 6)) * (0.6 + 0.4 * Math.sin(t * 2.3));
      }
      smoothAmp += (amp - smoothAmp) * 0.15;

      const accent = s === 'acting' ? AMBER : CYAN;
      const spin =
        s === 'acting' ? 1.8 : s === 'thinking' ? 1.0 : s === 'idle' ? 0.14 : 0.45;
      rot += spin / 60;
      const intensity =
        s === 'idle' ? 0.55 : s === 'thinking' ? 0.8 : s === 'acting' ? 1 : 0.9;

      ctx.clearRect(0, 0, size, size);

      // --- Aurora / ambient glow -----------------------------------------
      const aura = ctx.createRadialGradient(cx, cy, baseR * 0.2, cx, cy, baseR * 2.9);
      aura.addColorStop(0, rgba(accent, (0.16 + smoothAmp * 0.12) * intensity));
      aura.addColorStop(0.5, rgba(accent, 0.05 * intensity));
      aura.addColorStop(1, rgba(accent, 0));
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, size, size);

      // --- Rotating dashed rings -----------------------------------------
      for (let k = 0; k < 3; k++) {
        const r = baseR * (0.92 + k * 0.26);
        const dir = k % 2 === 0 ? 1 : -1;
        ctx.save();
        ctx.setLineDash([r * 0.5, r * 1.4, r * 0.15, r * 0.6]);
        ctx.lineDashOffset = -rot * (18 + k * 22) * dir;
        ctx.strokeStyle = rgba(accent, (0.14 + 0.05 * k) * intensity);
        ctx.lineWidth = 1.2;
        ctx.shadowColor = rgba(accent, 0.5);
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // --- Radar sweep (thinking / acting) -------------------------------
      if (s === 'thinking' || s === 'acting') {
        const a = rot * 2.4;
        const wedge = 0.55;
        const grad = ctx.createLinearGradient(
          cx,
          cy,
          cx + Math.cos(a) * baseR * 1.5,
          cy + Math.sin(a) * baseR * 1.5,
        );
        grad.addColorStop(0, rgba(accent, 0));
        grad.addColorStop(1, rgba(accent, 0.28 * intensity));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, baseR * 1.5, a - wedge, a);
        ctx.closePath();
        ctx.fill();
        // bright leading edge
        ctx.strokeStyle = rgba(accent, 0.7 * intensity);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * baseR * 1.5, cy + Math.sin(a) * baseR * 1.5);
        ctx.stroke();
      }

      // --- Orbiting particle halo ----------------------------------------
      ctx.save();
      ctx.shadowColor = rgba(accent, 0.8);
      ctx.shadowBlur = 8;
      for (let i = 0; i < PARTICLES; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const a = phase[i]! + rot * 0.5 * dir;
        const pr =
          baseR * 1.32 +
          Math.sin(t * 1.8 + phase[i]!) * 3 +
          smoothAmp * baseR * 0.55;
        const x = cx + Math.cos(a) * pr;
        const y = cy + Math.sin(a) * pr;
        const twinkle = 0.5 + 0.5 * Math.sin(t * 2.6 + i * 0.7);
        const dotR = 0.9 + twinkle * 1.4 + smoothAmp * 2;
        ctx.fillStyle = rgba(accent, (0.2 + twinkle * 0.5) * intensity);
        ctx.beginPath();
        ctx.arc(x, y, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // --- Audio-reactive rings ------------------------------------------
      if (audioReactive) {
        for (let i = 0; i < 4; i++) {
          const p = i / 4;
          const r = baseR * (0.85 + p * 0.5) + smoothAmp * baseR * (0.4 + p * 0.6);
          const alpha = (0.4 - p * 0.25) * (0.5 + smoothAmp);
          ctx.strokeStyle = rgba(accent, Math.max(0, alpha));
          ctx.lineWidth = s === 'speaking' ? 2 : 1.5;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // --- Breathing core ------------------------------------------------
      const breathe = 1 + 0.05 * Math.sin(t * 1.5);
      const coreR = baseR * 0.6 * breathe * (1 + smoothAmp * 0.18);
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
      core.addColorStop(0, rgba(accent, 0.6 * intensity));
      core.addColorStop(0.5, rgba(accent, 0.18 * intensity));
      core.addColorStop(1, rgba(accent, 0));
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fill();

      // bright center pip
      ctx.save();
      ctx.shadowColor = rgba(accent, 1);
      ctx.shadowBlur = 14;
      ctx.fillStyle = rgba(accent, 0.9 * intensity);
      ctx.beginPath();
      ctx.arc(cx, cy, 2 + smoothAmp * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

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
