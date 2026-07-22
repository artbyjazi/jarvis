'use client';

/**
 * HUD composition (PRD §7 zones):
 *   centre      → orb (with approval modal layered over it)
 *   right panel → transcript + answer surface
 *   bottom      → live task steps
 *   left rail   → ambient decoration + clock
 *   background  → circuit traces, brackets, sweep
 */
import Link from 'next/link';
import { HudProvider, useHud } from '@/lib/hud';
import { Orb } from '@/components/Orb';
import { Transcript } from '@/components/Transcript';
import { AnswerSurface } from '@/components/AnswerSurface';
import { TaskStrip } from '@/components/TaskStrip';
import { ApprovalModal } from '@/components/ApprovalModal';
import { LeftRail } from '@/components/decor/LeftRail';
import { Background } from '@/components/decor/Background';
import { DebugPanel } from '@/components/DebugPanel';

export default function Page() {
  return (
    <HudProvider>
      <Hud />
    </HudProvider>
  );
}

function Hud() {
  const { orbState, socket, state } = useHud();

  return (
    <>
      <Background />
      <main
        style={{
          position: 'relative',
          zIndex: 1,
          height: '100vh',
          display: 'grid',
          gridTemplateColumns: '96px 1fr 400px',
          gridTemplateRows: '1fr auto',
          gap: 14,
          padding: 14,
        }}
      >
        {/* Left rail (decor) */}
        <aside style={{ gridRow: '1 / 3' }}>
          <LeftRail />
        </aside>

        {/* Centre — orb + approval modal */}
        <section
          style={{
            position: 'relative',
            display: 'grid',
            placeItems: 'center',
            minHeight: 0,
          }}
        >
          <TopStatus socket={socket} state={state} orbState={orbState} />
          <Orb state={orbState} />
          <OrbCaption orbState={orbState} />
          <ApprovalModal />
        </section>

        {/* Right panel — transcript + answer */}
        <section
          style={{
            display: 'grid',
            gridTemplateRows: '1fr 1fr',
            gap: 14,
            minHeight: 0,
          }}
        >
          <Transcript />
          <AnswerSurface />
        </section>

        {/* Bottom — task steps (spans centre + right) */}
        <div style={{ gridColumn: '2 / 4' }}>
          <TaskStrip />
        </div>
      </main>

      {state.error && <ErrorToast />}
      <DebugPanel />
    </>
  );
}

function TopStatus({
  socket,
  state,
  orbState,
}: {
  socket: string;
  state: ReturnType<typeof useHud>['state'];
  orbState: string;
}) {
  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '4px 8px',
      }}
    >
      <Stat label="sidecar" ok={socket === 'connected'} text={socket} />
      <Stat label="voice" ok={state.connected} text={state.connected ? 'live' : 'off'} />
      <Stat
        label="browser"
        ok={state.browser.connected}
        text={state.browser.connected ? state.browser.title ?? 'connected' : 'offline'}
      />
      <Link href="/settings" className="label" style={{ marginLeft: 'auto' }}>
        settings →
      </Link>
    </div>
  );
}

function Stat({ label, ok, text }: { label: string; ok: boolean; text: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span className={`dot ${ok ? 'ok' : 'bad'}`} />
      <span className="label">{label}</span>
      <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{text}</span>
    </div>
  );
}

function OrbCaption({ orbState }: { orbState: string }) {
  return (
    <div
      style={{
        position: 'absolute',
        bottom: 24,
        left: 0,
        right: 0,
        textAlign: 'center',
      }}
    >
      <span
        className="label"
        style={{
          color: orbState === 'acting' ? 'var(--amber)' : 'var(--cyan-dim)',
          fontSize: 11,
        }}
      >
        {orbState}
      </span>
    </div>
  );
}

function ErrorToast() {
  const { state, dispatch } = useHud();
  return (
    <div
      onClick={() => dispatch({ kind: 'clearError' })}
      style={{
        position: 'fixed',
        bottom: 70,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 70,
        background: 'rgba(40, 8, 12, 0.92)',
        border: '1px solid var(--red)',
        color: 'var(--text)',
        padding: '10px 18px',
        fontSize: 12,
        cursor: 'pointer',
        maxWidth: 520,
      }}
    >
      {state.error} <span style={{ color: 'var(--text-faint)' }}>· click to dismiss</span>
    </div>
  );
}
