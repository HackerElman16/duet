/**
 * Web fetch tool: HTTP GET with sane defaults, timeout, and content-type
 * detection. HTML responses are stripped to text; JSON is parsed.
 */

import { z } from 'zod';
import { buildToolSpec, type RegisteredTool, type ToolContext } from './types.js';
import { ToolExecutionError, ToolTimeoutError } from '../errors/index.js';

const MAX_BYTES = 2 * 1024 * 1024;
const DEFAULT_TIMEOUT = 30_000;

function stripHtml(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export const fetchUrlTool: RegisteredTool = {
  name: 'fetch_url',
  description:
    'Fetch a URL over HTTP(S). Returns the response body (text or stripped HTML) and status code. JSON responses are parsed.',
  destructive: false,
  schema: z.object({
    url: z.string().url().describe('The URL to fetch (http or https)'),
    method: z.enum(['GET', 'POST']).optional().default('GET'),
    headers: z.record(z.string()).optional(),
    body: z.string().optional().describe('Request body for POST'),
    timeoutMs: z.number().int().positive().optional().default(DEFAULT_TIMEOUT),
    maxBytes: z.number().int().positive().optional().default(MAX_BYTES),
  }),
  inputSchema: {},
  validate(args) {
    return this.schema.parse(args);
  },
  spec() {
    return buildToolSpec(this.name, this.description, this.schema);
  },
  formatResult(result) {
    const r = result as { status: number; contentType: string; length: number };
    return `HTTP ${r.status} (${r.contentType}, ${r.length} bytes)`;
  },
  async execute(args, ctx) {
    const a = args as {
      url: string;
      method?: 'GET' | 'POST';
      headers?: Record<string, string>;
      body?: string;
      timeoutMs?: number;
      maxBytes?: number;
    };
    ctx.onActivity?.(`Fetching ${a.url}`);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), a.timeoutMs ?? DEFAULT_TIMEOUT);
    const onAbort = (): void => controller.abort();
    ctx.signal.addEventListener('abort', onAbort, { once: true });
    try {
      const res = await fetch(a.url, {
        method: a.method ?? 'GET',
        headers: a.headers,
        body: a.body,
        signal: controller.signal,
        redirect: 'follow',
      });
      const contentType = res.headers.get('content-type') ?? 'application/octet-stream';
      const reader = res.body?.getReader();
      let received = 0;
      const chunks: Uint8Array[] = [];
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            received += value.byteLength;
            if (received > (a.maxBytes ?? MAX_BYTES)) {
              await reader.cancel();
              throw new ToolExecutionError(
                'fetch_url',
                `Response exceeded ${a.maxBytes ?? MAX_BYTES} bytes`,
              );
            }
            chunks.push(value);
          }
        }
      }
      const buffer = Buffer.concat(chunks.map((c) => Buffer.from(c)));
      const text = buffer.toString('utf-8');
      let parsed: unknown = text;
      if (contentType.includes('json')) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = text;
        }
      } else if (contentType.includes('html')) {
        parsed = stripHtml(text);
      }
      return {
        status: res.status,
        ok: res.ok,
        contentType,
        length: received,
        body: parsed,
      };
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        throw new ToolTimeoutError('fetch_url', a.timeoutMs ?? DEFAULT_TIMEOUT);
      }
      throw new ToolExecutionError('fetch_url', String((e as Error).message), e);
    } finally {
      clearTimeout(timeoutId);
      ctx.signal.removeEventListener('abort', onAbort);
    }
  },
};
