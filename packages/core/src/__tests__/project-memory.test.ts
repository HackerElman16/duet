/**
 * Tests for the project memory loader.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { loadProjectMemory, memoryToSystemBlock, writeProjectMemory } from '../memory/project.js';

let tmp: string;

beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'duet-mem-'));
});

afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

describe('project memory', () => {
  it('returns undefined when no DUET.md', async () => {
    const r = await loadProjectMemory(tmp);
    expect(r).toBeUndefined();
  });

  it('loads DUET.md', async () => {
    await fs.writeFile(path.join(tmp, 'DUET.md'), 'be terse', 'utf-8');
    const r = await loadProjectMemory(tmp);
    expect(r?.content).toBe('be terse');
  });

  it('loads .duet/MEMORY.md', async () => {
    await fs.mkdir(path.join(tmp, '.duet'));
    await fs.writeFile(path.join(tmp, '.duet', 'MEMORY.md'), 'memory!', 'utf-8');
    const r = await loadProjectMemory(tmp);
    expect(r?.content).toBe('memory!');
  });

  it('memoryToSystemBlock', () => {
    const s = memoryToSystemBlock({ path: 'DUET.md', content: 'be terse', loadedAt: 0 });
    expect(s).toContain('be terse');
    expect(memoryToSystemBlock(undefined)).toBe('');
  });

  it('writeProjectMemory', async () => {
    const p = await writeProjectMemory(tmp, 'content');
    const got = await fs.readFile(p, 'utf-8');
    expect(got).toBe('content');
  });

  it('skips empty memory', async () => {
    await fs.writeFile(path.join(tmp, 'DUET.md'), '   \n  ', 'utf-8');
    expect(await loadProjectMemory(tmp)).toBeUndefined();
  });
});
