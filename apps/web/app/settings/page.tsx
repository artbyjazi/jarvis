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
  const [domains, setDomains] = useState('');

  const load = useCallback(async () => {
    try {
      const c = await getConfig();
      setCfg(c);
      setElAgent(c.elevenLabsAgentId);
      setModel(c.anthropicModel);
      setPort(String(c.chromeDebugPort));
      setDomains(c.allowlistedDomains.join('\n'));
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
        allowlistedDomains: domains
          .split('\n')
          .map((d) => d.trim())
          .filter(Boolean),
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
          label="Allowlisted domains"
          hint="One per line. Empty = agent is read-only everywhere until you approve each write."
        >
          <textarea
            rows={4}
            placeholder="example.com&#10;dashboard.internal"
            value={domains}
            onChange={(e) => setDomains(e.target.value)}
            style={{ ...inputStyle, resize: 'vertical' }}
          />
        </Field>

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
