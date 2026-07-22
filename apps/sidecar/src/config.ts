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

const McpServerSchema = z.object({
  name: z.string(),
  url: z.string(),
  authToken: z.string().default(''),
});

const ConfigSchema = z.object({
  elevenLabsApiKey: z.string().default(''),
  elevenLabsAgentId: z.string().default(''),
  anthropicApiKey: z.string().default(''),
  anthropicModel: z.string().default(DEFAULT_ANTHROPIC_MODEL),
  chromeDebugPort: z.number().int().positive().default(DEFAULT_CHROME_PORT),
  chromeUserDataDir: z.string().default(''),
  allowlistedDomains: z.array(z.string()).default([]),
  mcpServers: z.array(McpServerSchema).default([]),
  userContext: z.string().default(''),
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
  if (patch.chromeUserDataDir !== undefined) {
    next.chromeUserDataDir = patch.chromeUserDataDir.trim();
  }
  if (patch.userContext !== undefined) {
    next.userContext = patch.userContext;
  }
  if (patch.allowlistedDomains !== undefined) {
    next.allowlistedDomains = patch.allowlistedDomains
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
  }
  if (patch.mcpServers !== undefined) {
    // Full replace. A blank authToken preserves the existing token for the same-named server
    // (so the UI's write-only token field doesn't wipe secrets on unrelated edits).
    next.mcpServers = patch.mcpServers
      .filter((s) => s.name.trim() && s.url.trim())
      .map((s) => {
        const token = (s.authToken ?? '').trim();
        const prior = current.mcpServers.find((p) => p.name === s.name.trim());
        return {
          name: s.name.trim(),
          url: s.url.trim(),
          authToken: token || prior?.authToken || '',
        };
      });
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
    chromeUserDataDir: cfg.chromeUserDataDir,
    allowlistedDomains: cfg.allowlistedDomains,
    mcpServers: cfg.mcpServers.map((s) => ({
      name: s.name,
      url: s.url,
      hasAuth: s.authToken !== '',
    })),
    userContext: cfg.userContext,
  };
}

export { CONFIG_PATH };
