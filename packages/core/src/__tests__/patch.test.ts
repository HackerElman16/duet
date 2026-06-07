/**
 * Tests for the patch engine.
 */

import { describe, it, expect } from 'vitest';
import { applyUnifiedDiff, buildUnifiedDiff, parseUnifiedDiff } from '../tools/patch.js';

describe('patch engine', () => {
  it('applies a simple replacement', () => {
    const original = 'line1\nline2\nline3\n';
    const patch = `--- a/foo.txt\n+++ b/foo.txt\n@@ -1,3 +1,3 @@
 line1
-line2
+lineTWO
 line3
`;
    expect(applyUnifiedDiff(original, patch)).toBe('line1\nlineTWO\nline3\n');
  });

  it('applies insertions', () => {
    const original = 'a\nc\n';
    const patch = `--- a/foo\n+++ b/foo\n@@ -1,2 +1,3 @@
 a
+b
 c
`;
    expect(applyUnifiedDiff(original, patch)).toBe('a\nb\nc\n');
  });

  it('parses header', () => {
    const patch = `--- a/x\n+++ b/x\n@@ -1 +1 @@
-a
+b
`;
    const { path, hunks } = parseUnifiedDiff(patch);
    expect(path).toBe('x');
    expect(hunks.length).toBe(1);
  });

  it('buildUnifiedDiff and apply roundtrip', () => {
    const original = 'a\nb\nc\nd\n';
    const updated = 'a\nB\nc\nd\n';
    const diff = buildUnifiedDiff(original, updated, 'file.txt');
    expect(applyUnifiedDiff(original, diff)).toBe(updated);
  });

  it('rejects mismatched context', () => {
    const patch = `--- a/x\n+++ b/x\n@@ -1,2 +1,2 @@
-wrong
+right
 line2
`;
    expect(() => applyUnifiedDiff('a\nline2\n', patch)).toThrow();
  });
});
