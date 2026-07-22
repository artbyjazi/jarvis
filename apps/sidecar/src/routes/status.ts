/**
 * Connection-test route.
 *
 *   GET /api/status -> StatusResponse
 *
 * Each dependency is probed with the cheapest call that proves the credential works:
 *   - ElevenLabs: GET /v1/user   (auth check, no generation cost)
 *   - Anthropic:  GET /v1/models (auth check, no token cost)
 *   - Chrome:     GET http://localhost:<port>/json/version (CDP endpoint liveness)
 */
import { Router } from 'express';
import { getConfig } from '../config.ts';
import type { DependencyStatus, StatusResponse } from '@jarvis/shared';

export const statusRouter = Router();

async function testElevenLabs(key: string): Promise<DependencyStatus> {
  if (!key) return { ok: false, detail: 'No API key configured' };
  try {
    const res = await fetch('https://api.elevenlabs.io/v1/user', {
      headers: { 'xi-api-key': key },
    });
    if (res.ok) return { ok: true, detail: 'Key valid' };
    return { ok: false, detail: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, detail: String(err) };
  }
}

async function testAnthropic(key: string): Promise<DependencyStatus> {
  if (!key) return { ok: false, detail: 'No API key configured' };
  try {
    const res = await fetch('https://api.anthropic.com/v1/models', {
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    });
    if (res.ok) return { ok: true, detail: 'Key valid' };
    return { ok: false, detail: `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, detail: String(err) };
  }
}

async function testChrome(port: number): Promise<DependencyStatus> {
  try {
    const res = await fetch(`http://localhost:${port}/json/version`, {
      signal: AbortSignal.timeout(2000),
    });
    if (res.ok) {
      const info = (await res.json()) as { Browser?: string };
      return { ok: true, detail: info.Browser ?? 'CDP reachable' };
    }
    return { ok: false, detail: `HTTP ${res.status}` };
  } catch {
    return { ok: false, detail: `Not reachable on :${port}` };
  }
}

statusRouter.get('/status', async (_req, res) => {
  const cfg = getConfig();
  const [elevenLabs, anthropic, chrome] = await Promise.all([
    testElevenLabs(cfg.elevenLabsApiKey),
    testAnthropic(cfg.anthropicApiKey),
    testChrome(cfg.chromeDebugPort),
  ]);
  const body: StatusResponse = { elevenLabs, anthropic, chrome };
  res.json(body);
});
