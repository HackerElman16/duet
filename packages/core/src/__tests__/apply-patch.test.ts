/**
 * Tests for the apply_patch tool and the patch flow.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { applyPatchTool } from '../tools/files.js';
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

let tmp: string;
let ctx: ToolContext;

beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'duet-patch-'));
  ctx = {
    cwd: tmp,
    signal: new AbortController().signal,
    policy: makePolicy(),
    ask: async () => true,
  };
});

afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

describe('apply_patch', () => {
  it('applies a dry-run patch', async () => {
    await fs.writeFile(path.join(tmp, 'foo.txt'), 'a\nb\nc\n', 'utf-8');
    const patch = `--- a/foo.txt\n+++ b/foo.txt\n@@ -1,3 +1,3 @@
 a
-b
+B
 c
`;
    const r = await applyPatchTool.execute({ patch, dryRun: true }, ctx) as { dryRun: boolean; hunks: number };
    expect(r.dryRun).toBe(true);
    expect(r.hunks).toBe(1);
    // Original file unchanged
    expect(await fs.readFile(path.join(tmp, 'foo.txt'), 'utf-8')).toBe('a\nb\nc\n');
  });

  it('applies a real patch', async () => {
    await fs.writeFile(path.join(tmp, 'foo.txt'), 'a\nb\nc\n', 'utf-8');
    const patch = `--- a/foo.txt\n+++ b/foo.txt\n@@ -1,3 +1,3 @@
 a
-b
+B
 c
`;
    await applyPatchTool.execute({ patch }, ctx);
    expect(await fs.readFile(path.join(tmp, 'foo.txt'), 'utf-8')).toBe('a\nB\nc\n');
  });

  it('rejects without +++ header', async () => {
    await expect(
      applyPatchTool.execute({ patch: '@@ -1 +1 @@\n-a\n+b\n' }, ctx),
    ).rejects.toThrow();
  });
});
