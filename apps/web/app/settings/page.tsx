'use client';

/**
 * Settings — the only place the user enters secrets. Secrets are write-only in the UI:
 * the sidecar returns a masked preview + `configured` flag, never the raw value. A blank
 * secret field on save means "leave unchanged".
 */
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { getConfig, saveConfig, getStatus } from '@/lib/api';
import type {
  PublicConfig,
  StatusResponse,
  DependencyStatus,
} from '@jarvis/shared';

export default function Settings() {
  const [cfg, setCfg] = useState<PublicConfig | null>(null);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState<string>('');

  // Editable fields (secrets start blank = unchanged).
  const [elKey, setElKey] = useState('');
  const [elAgent, setElAgent] = useState('');
  const [anthKey, setAnthKey] = useState('');
  const [model, setModel] = useState('');
  const [port, setPort] = useState('9222');
  const [chromeDir, setChromeDir] = useState('');
  const [domains, setDomains] = useState('');
  const [userContext, setUserContext] = useState('');
  const [mcpServers, setMcpServers] = useState<
    { name: string; url: string; authToken: string; hasAuth: boolean }[]
  >([]);

  const load = useCallback(async () => {
    try {
      const c = await getConfig();
      setCfg(c);
      setElAgent(c.elevenLabsAgentId);
      setModel(c.anthropicModel);
      setPort(String(c.chromeDebugPort));
      setChromeDir(c.chromeUserDataDir);
      setDomains(c.allowlistedDomains.join('\n'));
      setUserContext(c.userContext);
      setMcpServers(
        c.mcpServers.map((s) => ({ name: s.name, url: s.url, authToken: '', hasAuth: s.hasAuth })),
      );
    } catch (e) {
      setMsg(`Could not reach sidecar: ${String(e)}`);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onSave = async () => {
    setSaving(true);
    setMsg('');
    try {
      const updated = await saveConfig({
        elevenLabsApiKey: elKey || undefined,
        elevenLabsAgentId: elAgent,
        anthropicApiKey: anthKey || undefined,
        anthropicModel: model,
        chromeDebugPort: Number(port) || 9222,
        chromeUserDataDir: chromeDir,
        userContext,
        allowlistedDomains: domains
          .split('\n')
          .map((d) => d.trim())
          .filter(Boolean),
        mcpServers: mcpServers
          .filter((s) => s.name.trim() && s.url.trim())
          .map((s) => ({
            name: s.name.trim(),
            url: s.url.trim(),
            authToken: s.authToken || undefined,
          })),
      });
      setCfg(updated);
      setElKey('');
      setAnthKey('');
      setMsg('Saved.');
    } catch (e) {
      setMsg(`Save failed: ${String(e)}`);
    } finally {
      setSaving(false);
    }
  };

  const updateMcp = (
    i: number,
    patch: Partial<{ name: string; url: string; authToken: string }>,
  ) => {
    setMcpServers((arr) => arr.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  };

  const onTest = async () => {
    setTesting(true);
    setMsg('');
    try {
      setStatus(await getStatus());
    } catch (e) {
      setMsg(`Test failed: ${String(e)}`);
    } finally {
      setTesting(false);
    }
  };

  return (
    <main style={{ padding: 32, height: '100vh', overflow: 'auto' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          gap: 16,
          marginBottom: 24,
        }}
      >
        <h1 style={{ color: 'var(--cyan)', letterSpacing: '0.2em', margin: 0 }}>
          SETTINGS
        </h1>
        <Link href="/" className="label">
          ← back to hud
        </Link>
        <Link href="/setup" className="label" style={{ marginLeft: 'auto' }}>
          setup guide →
        </Link>
      </div>

      <div style={{ display: 'grid', gap: 20, maxWidth: 620 }}>
        <Field label="ElevenLabs API key" hint={secretHint(cfg?.elevenLabsApiKey)}>
          <input
            type="password"
            placeholder={cfg?.elevenLabsApiKey.configured ? '•••• (set)' : 'xi-...'}
            value={elKey}
            onChange={(e) => setElKey(e.target.value)}
            style={inputStyle}
          />
        </Field>

        <Field label="ElevenLabs agent ID">
          <input
            type="text"
            placeholder="agent_..."
            value={elAgent}
            onChange={(e) => setElAgent(e.target.value)}
            style={inputStyle}
          />
        </Field>

        <Field label="Anthropic API key" hint={secretHint(cfg?.anthropicApiKey)}>
          <input
            type="password"
            placeholder={cfg?.anthropicApiKey.configured ? '•••• (set)' : 'sk-ant-...'}
            value={anthKey}
            onChange={(e) => setAnthKey(e.target.value)}
            style={inputStyle}
          />
        </Field>

        <Field label="Agent model">
          <input
            type="text"
            placeholder="claude-sonnet-5"
            value={model}
            onChange={(e) => setModel(e.target.value)}
            style={inputStyle}
          />
        </Field>

        <Field label="Chrome debug port">
          <input
            type="number"
            value={port}
            onChange={(e) => setPort(e.target.value)}
            style={{ ...inputStyle, width: 140 }}
          />
        </Field>

        <Field
          label="Chrome profile directory"
          hint="The agent's dedicated, persistent Chrome profile — sign into your accounts here once. Blank = ~/.jarvis-chrome. This can't be your normal Chrome profile (Chrome blocks automation on the default profile)."
        >
          <input
            type="text"
            placeholder="~/.jarvis-chrome (default)"
            value={chromeDir}
            onChange={(e) => setChromeDir(e.target.value)}
            style={inputStyle}
          />
        </Field>

        <Field
          label="Additional context"
          hint="Anything the agent should always know — who you are, your accounts and handles, preferences, how you like answers. Added to every request."
        >
          <textarea
            rows={5}
            placeholder={
              'e.g. My name is Jad. My main email is me@example.com.\n' +
              'My Instagram is @jad. When I say "the dashboard" I mean vercel.com.\n' +
              'Prefer short, direct answers.'
            }
            value={userContext}
            onChange={(e) => setUserContext(e.target.value)}
            style={{ ...inputStyle, resize: 'vertical' }}
          />
        </Field>

        <Field
          label="Allowlisted domains"
          hint="One per line. Empty = every form submit needs approval. A single line with * = allow ALL domains (full autonomous control — no auto-approval on form submits)."
        >
          <textarea
            rows={4}
            placeholder="example.com&#10;dashboard.internal"
            value={domains}
            onChange={(e) => setDomains(e.target.value)}
            style={{ ...inputStyle, resize: 'vertical' }}
          />
        </Field>

        <div style={{ display: 'grid', gap: 8 }}>
          <span className="label">MCP connections</span>
          <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>
            Connect any app that exposes a remote MCP server (Notion, Linear, GitHub, your own
            data). Claude reaches these tools directly. Paste the server URL and, if it needs one,
            an auth token.
          </span>

          {mcpServers.map((s, i) => (
            <div
              key={i}
              style={{
                display: 'grid',
                gridTemplateColumns: '150px 1fr 150px 32px',
                gap: 8,
                alignItems: 'center',
              }}
            >
              <input
                placeholder="name (e.g. notion)"
                value={s.name}
                onChange={(e) => updateMcp(i, { name: e.target.value })}
                style={inputStyle}
              />
              <input
                placeholder="https://mcp.example.com/mcp"
                value={s.url}
                onChange={(e) => updateMcp(i, { url: e.target.value })}
                style={inputStyle}
              />
              <input
                type="password"
                placeholder={s.hasAuth ? '•••• (set)' : 'auth token (optional)'}
                value={s.authToken}
                onChange={(e) => updateMcp(i, { authToken: e.target.value })}
                style={inputStyle}
              />
              <button
                onClick={() => setMcpServers((arr) => arr.filter((_, j) => j !== i))}
                style={{ ...ghostBtn, padding: '8px 0' }}
                title="remove"
              >
                ×
              </button>
            </div>
          ))}

          <button
            onClick={() =>
              setMcpServers((arr) => [...arr, { name: '', url: '', authToken: '', hasAuth: false }])
            }
            style={{ ...ghostBtn, justifySelf: 'start' }}
          >
            + add MCP server
          </button>
        </div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <button onClick={onSave} disabled={saving} style={primaryBtn}>
            {saving ? 'saving…' : 'save'}
          </button>
          <button onClick={onTest} disabled={testing} style={ghostBtn}>
            {testing ? 'testing…' : 'test connections'}
          </button>
          {msg && (
            <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>{msg}</span>
          )}
        </div>

        {status && (
          <div className="panel" style={{ padding: 16, display: 'grid', gap: 10 }}>
            <StatusRow name="ElevenLabs" s={status.elevenLabs} />
            <StatusRow name="Anthropic" s={status.anthropic} />
            <StatusRow name="Chrome (CDP)" s={status.chrome} />
          </div>
        )}
      </div>
    </main>
  );
}

function secretHint(s?: { configured: boolean; masked?: string }): string {
  if (!s) return '';
  return s.configured
    ? `set — ${s.masked ?? '••••'}. Leave blank to keep.`
    : 'not set';
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label style={{ display: 'grid', gap: 6 }}>
      <span className="label">{label}</span>
      {children}
      {hint && (
        <span style={{ fontSize: 10, color: 'var(--text-faint)' }}>{hint}</span>
      )}
    </label>
  );
}

function StatusRow({ name, s }: { name: string; s: DependencyStatus }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span className={`dot ${s.ok ? 'ok' : 'bad'}`} />
      <span style={{ minWidth: 130 }}>{name}</span>
      <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>{s.detail}</span>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  background: 'var(--bg-panel-solid)',
  border: '1px solid var(--border)',
  color: 'var(--text)',
  padding: '10px 12px',
  fontSize: 13,
  outline: 'none',
};

const primaryBtn: React.CSSProperties = {
  background: 'var(--cyan)',
  color: '#02181c',
  border: 'none',
  padding: '10px 22px',
  fontWeight: 700,
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
  fontSize: 12,
};

const ghostBtn: React.CSSProperties = {
  background: 'transparent',
  color: 'var(--cyan)',
  border: '1px solid var(--border-strong)',
  padding: '10px 22px',
  letterSpacing: '0.1em',
  textTransform: 'uppercase',
  fontSize: 12,
};
