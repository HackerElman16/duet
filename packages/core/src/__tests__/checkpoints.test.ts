/**
 * Tests for the checkpoint store.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { CheckpointStore } from '../agent/checkpoints.js';

let tmp: string;

beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'duet-cp-'));
});

afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

describe('CheckpointStore', () => {
  it('creates and lists checkpoints', async () => {
    const store = new CheckpointStore(tmp);
    await store.init();
    await store.create({
      description: 'cp1',
      messageIndex: 0,
      filePaths: ['/etc/hostname'],
      readFile: async (p) => {
        return (await fs.readFile(p, 'utf-8').catch(() => null)) ?? null;
      },
    });
    expect(store.list().length).toBe(1);
  });

  it('undo moves cursor back', async () => {
    const store = new CheckpointStore(tmp);
    await store.init();
    await store.create({
      description: 'a',
      messageIndex: 0,
      filePaths: [],
      readFile: async () => null,
    });
    await store.create({
      description: 'b',
      messageIndex: 1,
      filePaths: [],
      readFile: async () => null,
    });
    expect(store.list().length).toBe(2);
    const prev = await store.undo();
    expect(prev?.description).toBe('a');
  });

  it('redo moves cursor forward', async () => {
    const store = new CheckpointStore(tmp);
    await store.init();
    await store.create({ description: 'a', messageIndex: 0, filePaths: [], readFile: async () => null });
    await store.create({ description: 'b', messageIndex: 1, filePaths: [], readFile: async () => null });
    await store.undo();
    const next = await store.redo();
    expect(next?.description).toBe('b');
  });

  it('prune drops oldest', async () => {
    const store = new CheckpointStore(tmp);
    await store.init();
    for (let i = 0; i < 5; i++) {
      await store.create({ description: `c${i}`, messageIndex: i, filePaths: [], readFile: async () => null });
    }
    const dropped = await store.prune(3);
    expect(dropped).toBe(2);
    expect(store.list().length).toBe(3);
  });

  it('describe', async () => {
    const store = new CheckpointStore(tmp);
    await store.init();
    expect(store.describe()).toContain('No checkpoints');
    await store.create({ description: 'first', messageIndex: 0, filePaths: [], readFile: async () => null });
    expect(store.describe()).toContain('first');
  });
});
