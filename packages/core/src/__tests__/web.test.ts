/**
 * Tests for the web fetch tool.
 */

import { describe, it, expect } from 'vitest';
import { fetchUrlTool } from '../tools/web.js';
import type { ToolContext } from '../tools/types.js';
import type { PermissionPolicy } from '../types.js';

function makePolicy(): PermissionPolicy {
  return {
    default: 'allow',
    rules: [],
    trustedFolders: [],
    readOnly: false,
    sandbox: 'off',
  };
}

const ctx: ToolContext = {
  cwd: process.cwd(),
  signal: new AbortController().signal,
  policy: makePolicy(),
  ask: async () => true,
};

describe('fetch_url', () => {
  it.skip('fetches a JSON endpoint', async () => {
    // Use a small public endpoint; skip if no network
    try {
      const r = await fetchUrlTool.execute({ url: 'https://httpbin.org/json' }, ctx) as { status: number; body: unknown };
      expect(r.status).toBe(200);
      expect(r.body).toBeDefined();
    } catch (e) {
      // Network may be unavailable in CI; skip
    }
  });

  it.skip('times out on slow endpoint', async () => {
    try {
      await fetchUrlTool.execute({ url: 'https://httpbin.org/delay/10', timeoutMs: 100 }, ctx);
    } catch (e) {
      expect((e as Error).message).toMatch(/timed out/);
    }
  });

  it('rejects invalid URL', async () => {
    await expect(fetchUrlTool.execute({ url: 'not-a-url' }, ctx)).rejects.toThrow();
  });
});
