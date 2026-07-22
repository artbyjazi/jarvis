/**
 * Config HTTP routes.
 *
 *   GET  /api/config  -> PublicConfig  (masked, browser-safe)
 *   POST /api/config  -> PublicConfig  (apply partial update, then return masked view)
 *
 * Secrets are never returned. Blank secret fields on POST are treated as "leave unchanged".
 */
import { Router } from 'express';
import { toPublic, updateConfig } from '../config.ts';
import type { ConfigUpdate } from '@jarvis/shared';

export const configRouter = Router();

configRouter.get('/config', (_req, res) => {
  res.json(toPublic());
});

configRouter.post('/config', (req, res) => {
  const patch = (req.body ?? {}) as ConfigUpdate;
  try {
    const updated = updateConfig(patch);
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: String(err) });
  }
});
