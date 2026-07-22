'use client';

/**
 * M1 debug driver. Fires mock actions through the SAME reducer real events use, so the HUD
 * is fully exercised without voice or agent. Collapsible; intended for development only.
 */
import { useRef, useState } from 'react';
import { useHud } from '@/lib/hud';
import type { ServerEvent } from '@jarvis/shared';

export function DebugPanel() {
  const { dispatch } = useHud();
  const [open, setOpen] = useState(true);
  const seq = useRef(0);

  const server = (event: ServerEvent) => dispatch({ kind: 'server', event });

  const setOrb = (name: string) => {
    switch (name) {
      case 'idle':
        server({ type: 'agent.state', state: 'idle' });
        dispatch({ kind: 'voiceMode', mode: null });
        break;
      case 'listening':
        dispatch({ kind: 'voiceMode', mode: 'listening' });
        break;
      case 'thinking':
        dispatch({ kind: 'voiceMode', mode: null });
        server({ type: 'agent.state', state: 'thinking' });
        break;
      case 'acting':
        dispatch({ kind: 'voiceMode', mode: null });
        server({ type: 'agent.state', state: 'acting' });
        break;
      case 'speaking':
        dispatch({ kind: 'voiceMode', mode: 'speaking' });
        break;
    }
  };

  const addTask = (label: string, status: 'running' | 'done' | 'failed') => {
    const id = `t${seq.current}`;
    server({ type: 'task.step', id, label, status });
  };

  const demoAnswer = () => {
    server({
      type: 'answer',
      speech:
        "Your latest deployment finished about four minutes ago and it's live. I've put the details on screen.",
      render: {
        title: 'Deployment · production',
        markdown: 'Build **#4821** succeeded in 2m 14s. All checks green.',
        table: {
          columns: ['stage', 'time', 'status'],
          rows: [
            ['install', '31s', 'ok'],
            ['build', '1m 08s', 'ok'],
            ['deploy', '35s', 'ok'],
          ],
        },
        links: [{ label: 'Open deployment', url: 'https://example.com/deploys/4821' }],
      },
    });
  };

  // Scripted end-to-end scenario: think → act → answer, with task steps streaming.
  const runDemo = async () => {
    dispatch({ kind: 'reset' });
    dispatch({ kind: 'transcript', role: 'user', text: 'is my production deploy live?', final: true });
    setOrb('thinking');
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

    server({ type: 'task.step', id: 'd1', label: 'reading deploy API', status: 'running' });
    await wait(900);
    server({ type: 'task.step', id: 'd1', label: 'reading deploy API', status: 'done' });
    setOrb('acting');
    server({ type: 'task.step', id: 'd2', label: 'checking status page', status: 'running' });
    await wait(1100);
    server({ type: 'task.step', id: 'd2', label: 'checking status page', status: 'done' });
    setOrb('speaking');
    demoAnswer();
    dispatch({
      kind: 'transcript',
      role: 'agent',
      text: "Your latest deployment finished about four minutes ago and it's live.",
      final: true,
    });
    await wait(2200);
    setOrb('idle');
  };

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} style={fabStyle} title="open debug panel">
        ⚙ debug
      </button>
    );
  }

  return (
    <div className="panel" style={wrapStyle}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span className="label" style={{ color: 'var(--amber)' }}>
          debug · mock events
        </span>
        <button onClick={() => setOpen(false)} style={xStyle}>
          ×
        </button>
      </div>

      <Group title="orb state">
        {['idle', 'listening', 'thinking', 'acting', 'speaking'].map((s) => (
          <button key={s} onClick={() => setOrb(s)} style={btn}>
            {s}
          </button>
        ))}
      </Group>

      <Group title="tasks">
        <button onClick={() => addTask('fetching data', 'running')} style={btn}>
          + running
        </button>
        <button onClick={() => addTask('done step', 'done')} style={btn}>
          + done
        </button>
        <button onClick={() => addTask('failed step', 'failed')} style={btn}>
          + failed
        </button>
      </Group>

      <Group title="surfaces">
        <button onClick={demoAnswer} style={btn}>
          answer
        </button>
        <button
          onClick={() =>
            dispatch({ kind: 'transcript', role: 'user', text: 'what time is it in Tokyo?', final: true })
          }
          style={btn}
        >
          transcript
        </button>
        <button
          onClick={() =>
            server({
              type: 'approval.request',
              id: 'demo-1',
              description:
                'Submit the contact form on example.com with the message you drafted? This sends an email.',
            })
          }
          style={btn}
        >
          approval
        </button>
        <button onClick={() => server({ type: 'error', message: 'Demo error: something went wrong.' })} style={btn}>
          error
        </button>
        <button
          onClick={() =>
            server({ type: 'browser.state', connected: true, url: 'https://vercel.com', title: 'Vercel' })
          }
          style={btn}
        >
          browser on
        </button>
      </Group>

      <button onClick={runDemo} style={{ ...btn, background: 'var(--cyan)', color: '#02181c', fontWeight: 700 }}>
        ▶ run full demo
      </button>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <span className="label" style={{ fontSize: 8 }}>
        {title}
      </span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{children}</div>
    </div>
  );
}

const wrapStyle: React.CSSProperties = {
  position: 'fixed',
  bottom: 16,
  right: 16,
  width: 260,
  padding: 14,
  display: 'grid',
  gap: 14,
  zIndex: 60,
  background: 'var(--bg-panel-solid)',
};

const fabStyle: React.CSSProperties = {
  position: 'fixed',
  bottom: 16,
  right: 16,
  zIndex: 60,
  background: 'var(--bg-panel-solid)',
  color: 'var(--amber)',
  border: '1px solid var(--border-strong)',
  padding: '8px 12px',
  fontSize: 11,
  letterSpacing: '0.1em',
};

const btn: React.CSSProperties = {
  background: 'transparent',
  color: 'var(--text)',
  border: '1px solid var(--border)',
  padding: '6px 10px',
  fontSize: 11,
};

const xStyle: React.CSSProperties = {
  marginLeft: 'auto',
  background: 'transparent',
  color: 'var(--text-dim)',
  border: 'none',
  fontSize: 16,
  lineHeight: 1,
};
