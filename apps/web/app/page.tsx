'use client';

/**
 * HUD composition (PRD §7 zones):
 *   centre      → orb (with approval modal layered over it)
 *   right panel → transcript + answer surface
 *   bottom      → live task steps
 *   left rail   → ambient decoration + clock
 *   background  → circuit traces, brackets, sweep
 */
import { useCallback, useState } from 'react';
import Link from 'next/link';
import { launchBrowser } from '@/lib/api';
import { HudProvider, useHud } from '@/lib/hud';
import { VoiceBridge, useVoice } from '@/lib/voice';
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
      <VoiceBridge>
        <Hud />
      </VoiceBridge>
    </HudProvider>
  );
}

function Hud() {
  const { orbState, socket, state } = useHud();
  const voice = useVoice();

  // Orb amplitude: mic level while listening, output level while speaking.
  const getAmplitude = useCallback(() => {
    if (orbState === 'speaking') return voice.getOutputVolume();
    if (orbState === 'listening') return voice.getInputVolume();
    return 0;
  }, [orbState, voice]);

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
          <Orb state={orbState} getAmplitude={getAmplitude} />
          <OrbCaption orbState={orbState} />
          <VoiceControl
            connected={state.connected}
            connecting={voice.connecting}
            onConnect={voice.connect}
            onDisconnect={voice.disconnect}
          />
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
      <BrowserStat connected={state.browser.connected} title={state.browser.title} />
      <Link href="/setup" className="label" style={{ marginLeft: 'auto' }}>
        setup
      </Link>
      <Link href="/settings" className="label">
        settings →
      </Link>
    </div>
  );
}

function BrowserStat({ connected, title }: { connected: boolean; title?: string }) {
  const [busy, setBusy] = useState(false);
  const launch = async () => {
    setBusy(true);
    try {
      await launchBrowser();
    } catch {
      /* surfaced via error toast if the sidecar errors */
    } finally {
      setBusy(false);
    }
  };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <span className={`dot ${connected ? 'ok' : 'bad'}`} />
      <span className="label">browser</span>
      {connected ? (
        <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{title ?? 'connected'}</span>
      ) : (
        <button
          onClick={launch}
          disabled={busy}
          style={{
            background: 'transparent',
            color: 'var(--amber)',
            border: '1px solid var(--border-strong)',
            padding: '2px 8px',
            fontSize: 10,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
          }}
          title="Launch the dedicated agent Chrome (separate from this browser)"
        >
          {busy ? 'launching…' : 'launch chrome'}
        </button>
      )}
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

function VoiceControl({
  connected,
  connecting,
  onConnect,
  onDisconnect,
}: {
  connected: boolean;
  connecting: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}) {
  return (
    <div style={{ position: 'absolute', bottom: 54, left: 0, right: 0, textAlign: 'center' }}>
      {connected ? (
        <button
          onClick={onDisconnect}
          style={{
            background: 'transparent',
            color: 'var(--text-dim)',
            border: '1px solid var(--border-strong)',
            padding: '8px 20px',
            fontSize: 11,
            letterSpacing: '0.15em',
            textTransform: 'uppercase',
          }}
        >
          end session
        </button>
      ) : (
        <button
          onClick={onConnect}
          disabled={connecting}
          style={{
            background: connecting ? 'transparent' : 'var(--cyan)',
            color: connecting ? 'var(--cyan)' : '#02181c',
            border: '1px solid var(--cyan)',
            padding: '10px 26px',
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: '0.15em',
            textTransform: 'uppercase',
            boxShadow: connecting ? 'none' : '0 0 20px var(--cyan-glow)',
          }}
        >
          {connecting ? 'connecting…' : 'connect voice'}
        </button>
      )}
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
