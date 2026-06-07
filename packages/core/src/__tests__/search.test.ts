/**
 * Tests for the search tools (glob and grep).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { globTool, grepTool } from '../tools/search.js';
import type { ToolContext } from '../tools/types.js';
import type { PermissionPolicy } from '../types.js';

const policy: PermissionPolicy = {
  default: 'allow',
  rules: [],
  trustedFolders: [],
  readOnly: false,
  sandbox: 'off',
};

let tmp: string;
let ctx: ToolContext;

beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'duet-search-'));
  await fs.writeFile(path.join(tmp, 'a.ts'), 'const a = 1;', 'utf-8');
  await fs.writeFile(path.join(tmp, 'b.ts'), 'const b = 2;', 'utf-8');
  await fs.writeFile(path.join(tmp, 'c.md'), '# title', 'utf-8');
  await fs.mkdir(path.join(tmp, 'sub'));
  await fs.writeFile(path.join(tmp, 'sub', 'd.ts'), 'export const d = 4;', 'utf-8');
  ctx = {
    cwd: tmp,
    signal: new AbortController().signal,
    policy,
    ask: async () => true,
  };
});

afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

describe('glob', () => {
  it('finds ts files', async () => {
    const r = await globTool.execute({ pattern: '**/*.ts' }, ctx) as { matches: string[] };
    expect(r.matches).toContain('a.ts');
    expect(r.matches).toContain('b.ts');
    expect(r.matches.some((m) => m.includes('sub/d.ts'))).toBe(true);
    expect(r.matches.every((m) => m.endsWith('.ts'))).toBe(true);
  });

  it('respects maxResults', async () => {
    const r = await globTool.execute({ pattern: '**/*', maxResults: 2 }, ctx) as { matches: string[]; truncated: boolean };
    expect(r.matches.length).toBe(2);
    expect(r.truncated).toBe(true);
  });
});

describe('grep', () => {
  it('finds matching lines', async () => {
    const r = await grepTool.execute({ pattern: 'const' }, ctx) as { matches: { file: string; text: string }[] };
    expect(r.matches.length).toBeGreaterThanOrEqual(2);
  });

  it('handles invalid regex', async () => {
    await expect(grepTool.execute({ pattern: '[unclosed' }, ctx)).rejects.toThrow();
  });

  it('case-insensitive', async () => {
    const r = await grepTool.execute({ pattern: 'CONST', ignoreCase: true }, ctx) as { matches: unknown[] };
    expect(r.matches.length).toBeGreaterThan(0);
  });
});
