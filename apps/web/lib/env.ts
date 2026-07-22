/** Where the sidecar lives. Overridable at build time via NEXT_PUBLIC_SIDECAR_URL. */
export const SIDECAR_HTTP =
  process.env.NEXT_PUBLIC_SIDECAR_URL ?? 'http://localhost:8787';

export const SIDECAR_WS = SIDECAR_HTTP.replace(/^http/, 'ws') + '/ws';
