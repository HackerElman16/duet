/**
 * Tests for the file tools (read_file, write_file, edit_file, multi_edit).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { readFileTool, writeFileTool, editFileTool, multiEditTool, listDirTool } from '../tools/files.js';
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
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'duet-tools-'));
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

describe('readFileTool', () => {
  it('reads a file', async () => {
    await fs.writeFile(path.join(tmp, 'x.txt'), 'hello\nworld\n', 'utf-8');
    const r = await readFileTool.execute({ path: 'x.txt' }, ctx) as { content: string; lineCount: number };
    expect(r.content).toBe('hello\nworld\n');
    expect(r.lineCount).toBe(3);
  });

  it('throws on missing file', async () => {
    await expect(readFileTool.execute({ path: 'nope.txt' }, ctx)).rejects.toThrow();
  });
});

describe('writeFileTool', () => {
  it('creates a file', async () => {
    await writeFileTool.execute({ path: 'a.txt', content: 'hi' }, ctx);
    const content = await fs.readFile(path.join(tmp, 'a.txt'), 'utf-8');
    expect(content).toBe('hi');
  });

  it('overwrites an existing file', async () => {
    await fs.writeFile(path.join(tmp, 'a.txt'), 'old', 'utf-8');
    await writeFileTool.execute({ path: 'a.txt', content: 'new' }, ctx);
    const content = await fs.readFile(path.join(tmp, 'a.txt'), 'utf-8');
    expect(content).toBe('new');
  });

  it('rejects in read-only mode', async () => {
    ctx.policy.readOnly = true;
    await expect(writeFileTool.execute({ path: 'a.txt', content: 'x' }, ctx)).rejects.toThrow(/read-only/);
  });
});

describe('editFileTool', () => {
  it('replaces text', async () => {
    await fs.writeFile(path.join(tmp, 'a.txt'), 'hello world', 'utf-8');
    await editFileTool.execute({ path: 'a.txt', old_text: 'world', new_text: 'there' }, ctx);
    const c = await fs.readFile(path.join(tmp, 'a.txt'), 'utf-8');
    expect(c).toBe('hello there');
  });

  it('rejects when text appears multiple times', async () => {
    await fs.writeFile(path.join(tmp, 'a.txt'), 'a a a', 'utf-8');
    await expect(
      editFileTool.execute({ path: 'a.txt', old_text: 'a', new_text: 'b' }, ctx),
    ).rejects.toThrow(/appears/);
  });

  it('replace_all works', async () => {
    await fs.writeFile(path.join(tmp, 'a.txt'), 'a a a', 'utf-8');
    await editFileTool.execute({ path: 'a.txt', old_text: 'a', new_text: 'b', replace_all: true }, ctx);
    const c = await fs.readFile(path.join(tmp, 'a.txt'), 'utf-8');
    expect(c).toBe('b b b');
  });
});

describe('multiEditTool', () => {
  it('applies multiple edits', async () => {
    await fs.writeFile(path.join(tmp, 'a.txt'), 'foo bar', 'utf-8');
    await fs.writeFile(path.join(tmp, 'b.txt'), 'baz qux', 'utf-8');
    await multiEditTool.execute(
      {
        edits: [
          { path: 'a.txt', old_text: 'foo', new_text: 'FOO' },
          { path: 'b.txt', old_text: 'baz', new_text: 'BAZ' },
        ],
      },
      ctx,
    );
    expect(await fs.readFile(path.join(tmp, 'a.txt'), 'utf-8')).toBe('FOO bar');
    expect(await fs.readFile(path.join(tmp, 'b.txt'), 'utf-8')).toBe('BAZ qux');
  });

  it('rolls back on failure', async () => {
    await fs.writeFile(path.join(tmp, 'a.txt'), 'foo', 'utf-8');
    await expect(
      multiEditTool.execute(
        { edits: [{ path: 'a.txt', old_text: 'foo', new_text: 'bar' }, { path: 'a.txt', old_text: 'nonexistent', new_text: 'x' }] },
        ctx,
      ),
    ).rejects.toThrow();
    expect(await fs.readFile(path.join(tmp, 'a.txt'), 'utf-8')).toBe('foo');
  });
});

describe('listDirTool', () => {
  it('lists entries', async () => {
    await fs.writeFile(path.join(tmp, 'a.txt'), '', 'utf-8');
    await fs.mkdir(path.join(tmp, 'sub'));
    const r = await listDirTool.execute({ path: '.' }, ctx) as { entries: { name: string; type: string }[] };
    const names = r.entries.map((e) => e.name).sort();
    expect(names).toEqual(['a.txt', 'sub']);
  });
});
