/**
 * Config store — the ONLY place secrets live at rest.
 *
 * Persisted to ~/.jarvis/config.json with mode 0600. The raw file is never sent to the
 * browser: callers get a PublicConfig with masked previews + `configured` booleans.
 *
 * Windows note: POSIX file modes are only partially honoured by NTFS, so 0600 is a
 * best-effort hardening here rather than a hard guarantee. On macOS/Linux it is enforced.
 */
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  chmodSync,
} from 'node:fs';
import { z } from 'zod';
import {
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_CHROME_PORT,
  type PublicConfig,
  type ConfigUpdate,
} from '@jarvis/shared';

const CONFIG_DIR = join(homedir(), '.jarvis');
const CONFIG_PATH = join(CONFIG_DIR, 'config.json');

const ConfigSchema = z.object({
  elevenLabsApiKey: z.string().default(''),
  elevenLabsAgentId: z.string().default(''),
  anthropicApiKey: z.string().default(''),
  anthropicModel: z.string().default(DEFAULT_ANTHROPIC_MODEL),
  chromeDebugPort: z.number().int().positive().default(DEFAULT_CHROME_PORT),
  allowlistedDomains: z.array(z.string()).default([]),
});

export type Config = z.infer<typeof ConfigSchema>;

const EMPTY: Config = ConfigSchema.parse({});

let cache: Config | null = null;

function load(): Config {
  if (cache) return cache;
  if (!existsSync(CONFIG_PATH)) {
    cache = { ...EMPTY };
    return cache;
  }
  try {
    const raw = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
    cache = ConfigSchema.parse(raw);
  } catch (err) {
    console.error('[config] failed to parse config, using defaults:', err);
    cache = { ...EMPTY };
  }
  return cache;
}

function persist(cfg: Config): void {
  mkdirSync(CONFIG_DIR, { recursive: true });
  writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  try {
    chmodSync(CONFIG_PATH, 0o600);
  } catch {
    /* best-effort on Windows */
  }
  cache = cfg;
}

/** Full config including secrets — sidecar-internal use only. Never serialize to the browser. */
export function getConfig(): Config {
  return load();
}

/** Apply a partial update. Empty strings for secret fields are ignored (keep existing). */
export function updateConfig(patch: ConfigUpdate): PublicConfig {
  const current = load();
  const next: Config = { ...current };

  if (patch.elevenLabsApiKey && patch.elevenLabsApiKey.trim() !== '') {
    next.elevenLabsApiKey = patch.elevenLabsApiKey.trim();
  }
  if (patch.anthropicApiKey && patch.anthropicApiKey.trim() !== '') {
    next.anthropicApiKey = patch.anthropicApiKey.trim();
  }
  if (patch.elevenLabsAgentId !== undefined) {
    next.elevenLabsAgentId = patch.elevenLabsAgentId.trim();
  }
  if (patch.anthropicModel !== undefined && patch.anthropicModel.trim() !== '') {
    next.anthropicModel = patch.anthropicModel.trim();
  }
  if (patch.chromeDebugPort !== undefined) {
    next.chromeDebugPort = patch.chromeDebugPort;
  }
  if (patch.allowlistedDomains !== undefined) {
    next.allowlistedDomains = patch.allowlistedDomains
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
  }

  persist(next);
  return toPublic(next);
}

/** Mask a secret as "first4…last4", or undefined if empty. */
function mask(secret: string): string | undefined {
  if (!secret) return undefined;
  if (secret.length <= 8) return '•'.repeat(secret.length);
  return `${secret.slice(0, 4)}…${secret.slice(-4)}`;
}

/** Browser-safe projection of the config. */
export function toPublic(cfg: Config = load()): PublicConfig {
  return {
    elevenLabsApiKey: {
      configured: cfg.elevenLabsApiKey !== '',
      masked: mask(cfg.elevenLabsApiKey),
    },
    elevenLabsAgentId: cfg.elevenLabsAgentId,
    anthropicApiKey: {
      configured: cfg.anthropicApiKey !== '',
      masked: mask(cfg.anthropicApiKey),
    },
    anthropicModel: cfg.anthropicModel,
    chromeDebugPort: cfg.chromeDebugPort,
    allowlistedDomains: cfg.allowlistedDomains,
  };
}

export { CONFIG_PATH };
