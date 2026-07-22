/**
 * Shared contract between the Next.js HUD (apps/web) and the Node sidecar (apps/sidecar).
 *
 * This is the single source of truth for every message that crosses the WebSocket.
 * Both processes import from here so their message shapes can never silently drift apart.
 * Keep this file TYPES-ONLY (no runtime code) so it can be imported from both a Next.js
 * client bundle and a Node process without any build/transpile concerns.
 */

/** The five visual states of the agent orb (PRD §7 "Orb states"). */
export type OrbState =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'acting'
  | 'speaking';

/** Coarse agent lifecycle state emitted by the sidecar to drive the orb. */
export type AgentState = 'idle' | 'thinking' | 'acting';

/** Status of a single live task step shown in the bottom strip. */
export type TaskStepStatus = 'running' | 'done' | 'failed';

/**
 * Structured payload rendered to the answer surface. The agent's spoken answer never
 * contains URLs/IDs/hashes (those are read aloud badly) — they land here instead.
 */
export interface RenderPayload {
  /** Optional short heading for the answer card. */
  title?: string;
  /** Markdown body (links, prose). Rendered as-is in the answer surface. */
  markdown?: string;
  /** Fenced code / preformatted block. */
  code?: { language?: string; content: string };
  /** Simple key/value or tabular data. */
  table?: { columns: string[]; rows: string[][] };
  /** Named links surfaced separately so they are clickable. */
  links?: { label: string; url: string }[];
  /** Data-URL or sidecar-served path to a screenshot the agent captured. */
  imageUrl?: string;
}

/* ------------------------------------------------------------------ */
/* Sidecar -> UI events                                               */
/* ------------------------------------------------------------------ */

export type ServerEvent =
  | { type: 'agent.state'; state: AgentState }
  | { type: 'task.step'; id: string; label: string; status: TaskStepStatus }
  | { type: 'task.aborted'; reason: string }
  | { type: 'answer'; speech: string; render?: RenderPayload }
  | { type: 'approval.request'; id: string; description: string }
  | { type: 'browser.state'; connected: boolean; url?: string; title?: string }
  | { type: 'error'; message: string }
  /** Sent once on WS connect so a freshly-loaded UI can render current state. */
  | { type: 'hello'; browserConnected: boolean };

/* ------------------------------------------------------------------ */
/* UI -> Sidecar commands                                             */
/* ------------------------------------------------------------------ */

export type ClientCommand =
  | { type: 'ask'; query: string }
  | { type: 'approval.respond'; id: string; approved: boolean }
  | { type: 'abort' };

/* ------------------------------------------------------------------ */
/* Config (returned to the browser — NEVER includes raw secrets)      */
/* ------------------------------------------------------------------ */

/** One dependency's live connection status, shown on the settings page. */
export interface DependencyStatus {
  ok: boolean;
  detail?: string;
}

/** A remote MCP server the agent can reach (Notion, Linear, your own data, etc.). */
export interface McpServerInput {
  name: string;
  url: string;
  /** Optional bearer/OAuth token. Write-only in the UI. */
  authToken?: string;
}

/** Browser-safe view of an MCP server — the token is never returned, only whether one is set. */
export interface McpServerPublic {
  name: string;
  url: string;
  hasAuth: boolean;
}

/**
 * Safe, browser-facing view of the sidecar config. Secrets are represented only by a
 * `configured` boolean and a masked preview (e.g. "sk-…4f2a"); the raw value never leaves
 * the sidecar.
 */
export interface PublicConfig {
  elevenLabsApiKey: { configured: boolean; masked?: string };
  elevenLabsAgentId: string;
  anthropicApiKey: { configured: boolean; masked?: string };
  anthropicModel: string;
  chromeDebugPort: number;
  /** Where the agent's dedicated Chrome profile lives. Empty = default (~/.jarvis-chrome). */
  chromeUserDataDir: string;
  allowlistedDomains: string[];
  mcpServers: McpServerPublic[];
  /** Free-text context the user gives the agent (about them, their systems, preferences). */
  userContext: string;
}

/** Body accepted by the config-update endpoint. All fields optional (partial update). */
export interface ConfigUpdate {
  elevenLabsApiKey?: string;
  elevenLabsAgentId?: string;
  anthropicApiKey?: string;
  anthropicModel?: string;
  chromeDebugPort?: number;
  chromeUserDataDir?: string;
  allowlistedDomains?: string[];
  mcpServers?: McpServerInput[];
  userContext?: string;
}

/** Response of GET /api/status — connection tests for all three dependencies. */
export interface StatusResponse {
  elevenLabs: DependencyStatus;
  anthropic: DependencyStatus;
  chrome: DependencyStatus;
}

/** Default agent model — cost-conscious default (browser snapshots are token-heavy). */
export const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-5';

/** Default Chrome remote-debugging port. */
export const DEFAULT_CHROME_PORT = 9222;
