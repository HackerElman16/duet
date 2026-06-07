/**
 * Tests for the cache and embedding utilities.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { DiskLRUCache, cacheKey } from '../cache/index.js';
import { EmbeddingStore, cosineSimilarity } from '../cache/embeddings.js';
import { VectorIndex, simpleEmbed } from '../cache/vector.js';
import { TokenBucketLimiter } from '../cache/limiter.js';

let tmp: string;
beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'duet-cache-'));
});
afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

describe('DiskLRUCache', () => {
  it('set and get', async () => {
    const c = new DiskLRUCache<string>({ root: tmp, namespace: 'test' });
    await c.set('k', 'v');
    expect(await c.get('k')).toBe('v');
  });

  it('expired entries', async () => {
    const c = new DiskLRUCache<string>({ root: tmp, namespace: 'exp', ttlMs: 1 });
    await c.set('k', 'v');
    await new Promise((r) => setTimeout(r, 10));
    expect(await c.get('k')).toBeUndefined();
  });

  it('prune', async () => {
    const c = new DiskLRUCache<string>({ root: tmp, namespace: 'prune', ttlMs: 1 });
    await c.set('a', '1');
    await c.set('b', '2');
    await new Promise((r) => setTimeout(r, 10));
    const n = await c.prune();
    expect(n).toBe(2);
  });

  it('clear', async () => {
    const c = new DiskLRUCache<string>({ root: tmp, namespace: 'clear' });
    await c.set('a', '1');
    await c.clear();
    expect(await c.get('a')).toBeUndefined();
  });

  it('cacheKey stable', () => {
    expect(cacheKey(['a', 1])).toBe(cacheKey(['a', 1]));
    expect(cacheKey(['a', 1])).not.toBe(cacheKey(['a', 2]));
  });
});

describe('EmbeddingStore', () => {
  it('round trip', async () => {
    const s = new EmbeddingStore(tmp);
    await s.set('hi', [0.1, 0.2, 0.3], 'm');
    expect(await s.get('hi', 'm')).toEqual([0.1, 0.2, 0.3]);
  });

  it('batch with misses', async () => {
    const s = new EmbeddingStore(tmp);
    const v = await s.batch(['a', 'b', 'a'], 'm', async (t) => [t.length, 0, 0]);
    expect(v[0]).toEqual(v[2]);
  });

  it('cosineSimilarity', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1, 5);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0, 5);
  });
});

describe('VectorIndex', () => {
  it('add and search', async () => {
    const v = new VectorIndex(tmp);
    await v.load();
    const a = simpleEmbed('hello world');
    const b = simpleEmbed('goodbye world');
    v.add({ id: '1', text: 'a', vec: a, metadata: {} });
    v.add({ id: '2', text: 'b', vec: b, metadata: {} });
    const r = v.search(a, 1);
    expect(r[0]!.doc.id).toBe('1');
  });
});

describe('TokenBucketLimiter', () => {
  it('take within capacity', async () => {
    const l = new TokenBucketLimiter(tmp);
    expect(await l.take({ id: 'x', capacity: 3, refillPerSec: 0 }, 2)).toBe(true);
    expect(await l.take({ id: 'x', capacity: 3, refillPerSec: 0 }, 2)).toBe(false);
  });

  it('refills over time', async () => {
    const l = new TokenBucketLimiter(tmp);
    expect(await l.take({ id: 'y', capacity: 1, refillPerSec: 100 }, 1)).toBe(true);
    await new Promise((r) => setTimeout(r, 50));
    expect(await l.take({ id: 'y', capacity: 1, refillPerSec: 100 }, 1)).toBe(true);
  });
});
