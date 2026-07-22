'use client';

/**
 * In-app setup guide. Open-source users land here to wire up their own keys, ElevenLabs
 * agent, dedicated Chrome, and account logins — without reading the repo. Linked from the
 * HUD and Settings.
 */
import { useState } from 'react';
import Link from 'next/link';

const SYSTEM_PROMPT = `You are the voice interface for a local assistant. You do not answer questions yourself and you have no knowledge of the user's systems.

For ANY request that needs information, action, or looking something up, call ask_agent with the user's request. Do not guess or answer from your own knowledge.

Before calling ask_agent, say a brief acknowledgement — "checking that now", "one moment". Keep it under six words.

When ask_agent returns, relay the result conversationally. Never read URLs, IDs, hashes, or long numbers aloud — say "I've put it on screen." Keep spoken answers under three sentences.`;

export default function Setup() {
  return (
    <main style={{ padding: 32, height: '100vh', overflow: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, marginBottom: 8 }}>
        <h1 style={{ color: 'var(--cyan)', letterSpacing: '0.2em', margin: 0 }}>SETUP</h1>
        <Link href="/" className="label">← back to hud</Link>
        <Link href="/settings" className="label" style={{ marginLeft: 'auto' }}>settings →</Link>
      </div>
      <p style={{ color: 'var(--text-dim)', fontSize: 13, maxWidth: 720, marginTop: 0 }}>
        Five steps to a working voice agent. The reasoning is done by <strong style={{ color: 'var(--text)' }}>Claude</strong>;
        ElevenLabs is only the voice, and the agent drives a <strong style={{ color: 'var(--text)' }}>separate, dedicated Chrome</strong>.
      </p>

      <div style={{ display: 'grid', gap: 18, maxWidth: 760, marginTop: 24 }}>
        <Step n={1} title="Get your API keys">
          <ul style={ulStyle}>
            <li><b>Anthropic</b> (the brain) — <A href="https://console.anthropic.com">console.anthropic.com</A> → API keys.</li>
            <li><b>ElevenLabs</b> (the voice) — <A href="https://elevenlabs.io/app/settings/api-keys">elevenlabs.io → profile → API Keys</A>. A key scoped to <em>Conversational AI</em> is fine.</li>
          </ul>
          <p style={pStyle}>Paste both into <Link href="/settings" style={linkStyle}>Settings</Link> and hit <b>Save</b>.</p>
        </Step>

        <Step n={2} title="Create the ElevenLabs voice agent">
          <p style={pStyle}>
            In ElevenLabs, go to <A href="https://elevenlabs.io/app/agents/agents">Agents</A> → <b>New agent</b> → <b>Blank</b>. Then, in the agent's config:
          </p>
          <ul style={ulStyle}>
            <li><b>Voice</b> — pick any voice.</li>
            <li><b>System prompt</b> — replace the default with the prompt below (it must not answer on its own — only route to Claude):</li>
          </ul>
          <CopyBlock text={SYSTEM_PROMPT} />
          <ul style={ulStyle}>
            <li>
              <b>Tools → Add tool → Client</b>. This is the bridge to Claude — without it the agent just chats to itself. Configure it exactly:
              <div style={specStyle}>
                <Row k="Name" v="ask_agent" mono />
                <Row k="Wait for response" v="ON  ← required" />
                <Row k="Parameter" v='request  (type String, Required, Value Type "LLM Prompt")' mono />
                <Row k="Param description" v="The user's full request, verbatim." />
                <Row k="Response timeout" v="~120 seconds (default 1s is far too short)" />
              </div>
            </li>
            <li><b>Publish</b>, then copy the <b>Agent ID</b> (<code style={codeStyle}>agent_…</code>) into <Link href="/settings" style={linkStyle}>Settings</Link>.</li>
          </ul>
          <p style={pStyle}>Back in Settings, hit <b>Test connections</b> — ElevenLabs should go green (“Key + agent valid”).</p>
        </Step>

        <Step n={3} title="Launch the agent's dedicated Chrome">
          <p style={pStyle}>
            The agent drives its own Chrome — <b>never</b> the one showing this dashboard. Start it with the
            <code style={codeStyle}> launch chrome</code> button in the HUD status bar, or run:
          </p>
          <CopyBlock text="npm run chrome" mono />
          <p style={pStyle}>
            This opens a fresh Chrome on a separate profile with remote debugging on. Chrome 136+ blocks debugging on your
            normal profile, which is exactly why this is separate.
          </p>
        </Step>

        <Step n={4} title="Sign into your accounts in that Chrome (Google, etc.)">
          <p style={pStyle}>
            In the <b>dedicated Chrome window that just opened</b> (not your everyday browser), sign into the accounts you want
            the agent to use — <b>Google / Gmail</b>, and anything else (GitHub, your dashboards, socials). Do this once; the
            session persists in that profile.
          </p>
          <p style={{ ...pStyle, color: 'var(--amber)' }}>
            The agent can see and act on whatever is logged in here. Only sign into accounts you're comfortable letting it use.
          </p>
        </Step>

        <Step n={5} title="Connect and talk">
          <p style={pStyle}>
            Back on the <Link href="/" style={linkStyle}>HUD</Link>, click <b>connect voice</b>, allow the microphone, and speak.
            You should see the orb go <span style={{ color: 'var(--cyan)' }}>thinking</span> and task steps stream while Claude works.
          </p>
          <p style={pStyle}>
            Autonomy: in Settings, <code style={codeStyle}>*</code> in the allowlist lets the agent submit forms on any site without
            asking. It still asks before payments, sending messages, deleting, or posting.
          </p>
        </Step>
      </div>

      <div style={{ height: 40 }} />
    </main>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="panel" style={{ padding: 20, display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span
          style={{
            width: 26, height: 26, borderRadius: '50%', flexShrink: 0,
            border: '1px solid var(--cyan)', color: 'var(--cyan)',
            display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 700,
            boxShadow: '0 0 10px var(--cyan-glow)',
          }}
        >
          {n}
        </span>
        <h2 style={{ margin: 0, fontSize: 15, color: 'var(--text)', letterSpacing: '0.05em' }}>{title}</h2>
      </div>
      <div style={{ paddingLeft: 38 }}>{children}</div>
    </div>
  );
}

function CopyBlock({ text, mono }: { text: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard blocked; user can select manually */
    }
  };
  return (
    <div style={{ position: 'relative' }}>
      <pre
        style={{
          margin: '8px 0', padding: 12, paddingRight: 70,
          background: 'var(--bg-panel-solid)', border: '1px solid var(--border)',
          overflow: 'auto', fontSize: 12, color: 'var(--text)',
          whiteSpace: mono ? 'pre' : 'pre-wrap', lineHeight: 1.5,
        }}
      >
        {text}
      </pre>
      <button
        onClick={copy}
        style={{
          position: 'absolute', top: 14, right: 10,
          background: copied ? 'var(--green)' : 'transparent',
          color: copied ? '#02181c' : 'var(--cyan)',
          border: '1px solid var(--border-strong)', padding: '3px 10px', fontSize: 10,
          letterSpacing: '0.1em', textTransform: 'uppercase',
        }}
      >
        {copied ? 'copied' : 'copy'}
      </button>
    </div>
  );
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div style={{ display: 'flex', gap: 10, fontSize: 12, padding: '3px 0' }}>
      <span style={{ color: 'var(--text-dim)', minWidth: 140, flexShrink: 0 }}>{k}</span>
      <span style={{ color: 'var(--text)', fontFamily: mono ? 'var(--mono)' : undefined }}>{v}</span>
    </div>
  );
}

function A({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" style={linkStyle}>
      {children}
    </a>
  );
}

const ulStyle: React.CSSProperties = { margin: '6px 0', paddingLeft: 18, display: 'grid', gap: 6, fontSize: 13, lineHeight: 1.6, color: 'var(--text-dim)' };
const pStyle: React.CSSProperties = { margin: '6px 0', fontSize: 13, lineHeight: 1.6, color: 'var(--text-dim)' };
const linkStyle: React.CSSProperties = { color: 'var(--cyan)' };
const codeStyle: React.CSSProperties = { background: 'var(--bg-panel-solid)', border: '1px solid var(--border)', padding: '1px 5px', fontSize: 12, color: 'var(--green)' };
const specStyle: React.CSSProperties = { margin: '8px 0', padding: 12, background: 'var(--bg-panel-solid)', border: '1px solid var(--border)' };
