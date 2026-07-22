/** Thin fetch helpers for the sidecar's HTTP API. */
import { SIDECAR_HTTP } from './env';
import type {
  PublicConfig,
  ConfigUpdate,
  StatusResponse,
} from '@jarvis/shared';

export async function getConfig(): Promise<PublicConfig> {
  const res = await fetch(`${SIDECAR_HTTP}/api/config`);
  if (!res.ok) throw new Error(`config GET failed: ${res.status}`);
  return res.json();
}

export async function saveConfig(patch: ConfigUpdate): Promise<PublicConfig> {
  const res = await fetch(`${SIDECAR_HTTP}/api/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(`config POST failed: ${res.status}`);
  return res.json();
}

export async function getStatus(): Promise<StatusResponse> {
  const res = await fetch(`${SIDECAR_HTTP}/api/status`);
  if (!res.ok) throw new Error(`status GET failed: ${res.status}`);
  return res.json();
}

/** Mint a fresh ElevenLabs conversation token (WebRTC). Minted per session start. */
export async function mintVoiceSession(): Promise<{
  conversationToken: string;
  agentId: string;
}> {
  const res = await fetch(`${SIDECAR_HTTP}/api/voice/session`, {
    method: 'POST',
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `voice session failed: ${res.status}`);
  }
  return res.json();
}
