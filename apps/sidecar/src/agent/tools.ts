/**
 * Tool registry for the agent loop.
 *
 * M3 ships two tools: http_request (generic HTTP — the API-first path) and present_result
 * (the terminal two-channel answer). Browser tools are added in M4/M5. Each tool has a JSON
 * schema Claude sees, plus a server-side executor.
 */
import type Anthropic from '@anthropic-ai/sdk';
import type { RenderPayload } from '@jarvis/shared';

export const TOOLS: Anthropic.Tool[] = [
  {
    name: 'http_request',
    description:
      'Make an HTTP request to any URL and get the response. Use this for anything with an API — it is faster and more reliable than the browser. Returns status, key headers, and a (possibly truncated) body.',
    input_schema: {
      type: 'object',
      properties: {
        method: {
          type: 'string',
          enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'],
        },
        url: { type: 'string', description: 'Absolute http(s) URL.' },
        headers: {
          type: 'object',
          description: 'Optional request headers as string key/value pairs.',
          additionalProperties: { type: 'string' },
        },
        body: { type: 'string', description: 'Optional request body (string).' },
      },
      required: ['method', 'url'],
    },
  },
  {
    name: 'request_approval',
    description:
      'Ask the user to approve an IRREVERSIBLE action before doing it: a payment, sending a message or email, deleting, publishing, or posting publicly. This BLOCKS until they answer. Call it first, then proceed only if approved.',
    input_schema: {
      type: 'object',
      properties: {
        action_description: {
          type: 'string',
          description: 'Plain-language description of exactly what you are about to do.',
        },
      },
      required: ['action_description'],
    },
  },
  {
    name: 'present_result',
    description:
      'Finish the task. Call this exactly once, last. "speech" is the short spoken answer (no URLs/IDs). "render" carries anything visual — links, code, tables, long identifiers — shown on screen.',
    input_schema: {
      type: 'object',
      properties: {
        speech: {
          type: 'string',
          description: 'Short spoken answer, two or three sentences, no URLs or long numbers.',
        },
        render: {
          type: 'object',
          description: 'Optional structured payload shown on the answer surface.',
          properties: {
            title: { type: 'string' },
            markdown: { type: 'string' },
            code: {
              type: 'object',
              properties: {
                language: { type: 'string' },
                content: { type: 'string' },
              },
              required: ['content'],
            },
            table: {
              type: 'object',
              properties: {
                columns: { type: 'array', items: { type: 'string' } },
                rows: {
                  type: 'array',
                  items: { type: 'array', items: { type: 'string' } },
                },
              },
              required: ['columns', 'rows'],
            },
            links: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  label: { type: 'string' },
                  url: { type: 'string' },
                },
                required: ['label', 'url'],
              },
            },
          },
        },
      },
      required: ['speech'],
    },
  },
];

/** Result of present_result, parsed from Claude's tool input. */
export interface PresentResult {
  speech: string;
  render?: RenderPayload;
}

const MAX_BODY_CHARS = 8000;

/**
 * Execute http_request. Returns a compact string for the tool_result. Only http/https is
 * allowed; other schemes are refused (light SSRF guard for a personal-use tool).
 */
export async function runHttpRequest(input: {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: string;
}): Promise<string> {
  let parsed: URL;
  try {
    parsed = new URL(input.url);
  } catch {
    return `Error: invalid URL "${input.url}".`;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return `Error: refusing non-http(s) URL scheme "${parsed.protocol}".`;
  }

  try {
    const res = await fetch(input.url, {
      method: input.method,
      headers: input.headers,
      body: input.body,
      signal: AbortSignal.timeout(15_000),
    });

    const contentType = res.headers.get('content-type') ?? '';
    let bodyText = await res.text();
    let truncated = false;
    if (bodyText.length > MAX_BODY_CHARS) {
      bodyText = bodyText.slice(0, MAX_BODY_CHARS);
      truncated = true;
    }

    return [
      `HTTP ${res.status} ${res.statusText}`,
      `content-type: ${contentType}`,
      '',
      bodyText,
      truncated ? `\n…[truncated at ${MAX_BODY_CHARS} chars]` : '',
    ].join('\n');
  } catch (err) {
    return `Error performing request: ${String(err)}`;
  }
}
