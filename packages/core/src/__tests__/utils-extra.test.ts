/**
 * Tests for the LRU cache, rate limiter, and emitter.
 */

import { describe, it, expect } from 'vitest';
import { LRU } from '../utils/lru.js';
import { RateLimiter } from '../utils/rateLimit.js';
import { Emitter } from '../utils/emitter.js';
import { pLimit, pAll } from '../utils/pLimit.js';
import { diffLines, diffWords } from '../utils/diff.js';

describe('LRU', () => {
  it('evicts oldest', () => {
    const c = new LRU<string, number>(2);
    c.set('a', 1);
    c.set('b', 2);
    c.set('c', 3);
    expect(c.get('a')).toBeUndefined();
    expect(c.get('b')).toBe(2);
    expect(c.get('c')).toBe(3);
  });

  it('recently used stays', () => {
    const c = new LRU<string, number>(2);
    c.set('a', 1);
    c.set('b', 2);
    c.get('a'); // bumps a
    c.set('c', 3);
    expect(c.get('a')).toBe(1);
    expect(c.get('b')).toBeUndefined();
  });

  it('has/delete/clear', () => {
    const c = new LRU<string, number>(10);
    c.set('a', 1);
    expect(c.has('a')).toBe(true);
    c.delete('a');
    expect(c.has('a')).toBe(false);
    c.set('b', 2);
    c.clear();
    expect(c.size()).toBe(0);
  });
});

describe('RateLimiter', () => {
  it('initial burst is available', () => {
    const r = new RateLimiter({ tokensPerSecond: 1, burst: 3 });
    expect(r.tryAcquire()).toBe(true);
    expect(r.tryAcquire()).toBe(true);
    expect(r.tryAcquire()).toBe(true);
    expect(r.tryAcquire()).toBe(false);
  });

  it('refills over time', async () => {
    const r = new RateLimiter({ tokensPerSecond: 100, burst: 1 });
    r.tryAcquire();
    expect(r.tryAcquire()).toBe(false);
    await new Promise((res) => setTimeout(res, 50));
    expect(r.tryAcquire()).toBe(true);
  });
});

describe('Emitter', () => {
  it('fires handlers', async () => {
    const e = new Emitter<{ ping: number }>();
    let received = 0;
    e.on('ping', () => received++);
    await e.emit('ping', 1);
    expect(received).toBe(1);
  });

  it('off removes handler', async () => {
    const e = new Emitter<{ ping: number }>();
    let n = 0;
    const h = () => n++;
    e.on('ping', h);
    e.off('ping', h);
    await e.emit('ping', 1);
    expect(n).toBe(0);
  });

  it('listenerCount', () => {
    const e = new Emitter<{ a: void; b: void }>();
    e.on('a', () => {});
    e.on('a', () => {});
    e.on('b', () => {});
    expect(e.listenerCount('a')).toBe(2);
    expect(e.listenerCount('b')).toBe(1);
  });
});

describe('pLimit', () => {
  it('respects concurrency', async () => {
    const limit = pLimit(2);
    let active = 0;
    let peak = 0;
    const tasks = Array.from({ length: 10 }, () =>
      limit(async () => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 10));
        active--;
        return active;
      }),
    );
    await Promise.all(tasks);
    expect(peak).toBeLessThanOrEqual(2);
  });

  it('pAll', async () => {
    const out = await pAll([1, 2, 3, 4], async (n) => n * 2, 2);
    expect(out).toEqual([2, 4, 6, 8]);
  });
});

describe('diff', () => {
  it('diffLines finds changes', () => {
    const r = diffLines('a\nb\nc', 'a\nB\nc');
    expect(r.filter((x) => x.kind !== 'equal').length).toBe(2);
  });

  it('diffWords splits by words', () => {
    const r = diffWords('hello world', 'hello there');
    const adds = r.filter((x) => x.kind === 'add').map((x) => x.text);
    expect(adds).toContain('there');
  });
});
