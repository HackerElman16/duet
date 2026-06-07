/**
 * Tests for diff render.
 */

import { describe, it, expect } from 'vitest';
import { renderDiff, diffStats } from '../diff/render.js';
import { parsePatch, applyPatch, buildPatch } from '../diff/patch.js';
import { diffLines as diffLibLines } from 'diff';

describe('diff', () => {
  it('renderDiff stats', () => {
    const r = renderDiff('a\nb\nc', 'a\nB\nc', { context: 1 });
    expect(r.stats.added).toBe(1);
    expect(r.stats.removed).toBe(1);
  });

  it('diffStats', () => {
    const changes = diffLibLines('a\nb', 'a\nB\nC');
    const s = diffStats(changes);
    expect(s.added).toBe(2);
    expect(s.removed).toBe(1);
  });
});

describe('patch', () => {
  it('roundtrip', () => {
    const a = 'one\ntwo\nthree\nfour\n';
    const b = 'one\nTWO\nthree\nfour\n';
    const patch = buildPatch('a', 'b', a, b);
    const parsed = parsePatch(patch);
    expect(parsed.length).toBe(1);
    const out = applyPatch(a, patch);
    expect(out).toBe(b);
  });

  it('parsePatch empty', () => {
    expect(parsePatch('')).toEqual([]);
  });
});
