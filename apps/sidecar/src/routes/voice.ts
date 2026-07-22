/**
 * Voice session route.
 *
 *   POST /api/voice/session -> { conversationToken, agentId }
 *
 * Mints a fresh ElevenLabs WebRTC conversation token using the stored API key. The key
 * NEVER leaves the sidecar — the browser only ever receives the short-lived token
 * (PRD §3 / §10). Tokens expire ~15 min, so this is called per session start, not at load.
 */
import { Router } from 'express';
import { getConfig } from '../config.ts';

export const voiceRouter = Router();

voiceRouter.post('/voice/session', async (_req, res) => {
  const cfg = getConfig();
  if (!cfg.elevenLabsApiKey) {
    return res.status(400).json({ error: 'ElevenLabs API key not configured' });
  }
  if (!cfg.elevenLabsAgentId) {
    return res.status(400).json({ error: 'ElevenLabs agent ID not configured' });
  }

  try {
    const url = new URL('https://api.elevenlabs.io/v1/convai/conversation/token');
    url.searchParams.set('agent_id', cfg.elevenLabsAgentId);

    const r = await fetch(url, { headers: { 'xi-api-key': cfg.elevenLabsApiKey } });
    if (!r.ok) {
      const detail = await r.text().catch(() => '');
      return res
        .status(502)
        .json({ error: `ElevenLabs token request failed: ${r.status} ${detail}`.trim() });
    }

    const body = (await r.json()) as { token?: string };
    if (!body.token) {
      return res.status(502).json({ error: 'ElevenLabs returned no token' });
    }

    res.json({ conversationToken: body.token, agentId: cfg.elevenLabsAgentId });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});
