/**
 * Tests for utility helpers.
 */

import { describe, it, expect } from 'vitest';
import { truncateMiddle, truncateEnd, wordTruncate, lineTruncate } from '../utils/truncate.js';
import { snakeCase, camelCase, pascalCase, kebabCase, slug, normalizeWhitespace, wrapText, dedent, indent } from '../utils/text.js';
import { expandHome, normalize, isInside, splitPath, isHidden, safeRelative, isDangerousPath } from '../utils/path.js';
import { clamp, mean, median, stddev, percentile, sum } from '../utils/math.js';
import { safeStringify, safeParse, extractJsonObject, deepEqual, deepClone, deepMerge } from '../utils/json.js';
import { compress, decompress } from '../utils/compress.js';
import { envInt, envFloat, envFlag, envList } from '../utils/env.js';

describe('truncate', () => {
  it('truncateMiddle', () => {
    const out = truncateMiddle('x'.repeat(1000), { maxChars: 100, headChars: 30, tailChars: 30, marker: '[skip]' });
    expect(out).toContain('[skip]');
  });
  it('truncateEnd', () => {
    expect(truncateEnd('hello world', 5)).toBe('hello…[truncated]');
  });
  it('wordTruncate', () => {
    expect(wordTruncate('hello beautiful world', 10)).toContain('…');
  });
  it('lineTruncate', () => {
    expect(lineTruncate('a\nb\nc\nd\ne\nf', 4)).toContain('…');
  });
});

describe('text', () => {
  it('snakeCase', () => {
    expect(snakeCase('HelloWorld')).toBe('hello_world');
    expect(snakeCase('hello-world')).toBe('hello_world');
  });
  it('camelCase', () => {
    expect(camelCase('hello-world')).toBe('helloWorld');
  });
  it('pascalCase', () => {
    expect(pascalCase('hello-world')).toBe('HelloWorld');
  });
  it('kebabCase', () => {
    expect(kebabCase('HelloWorld')).toBe('hello-world');
  });
  it('slug', () => {
    expect(slug('Hello, World!')).toBe('hello-world');
  });
  it('normalizeWhitespace', () => {
    expect(normalizeWhitespace('a  b\nc')).toBe('a b c');
  });
  it('wrapText', () => {
    const out = wrapText('the quick brown fox', 10);
    expect(out.split('\n').length).toBeGreaterThan(1);
  });
  it('dedent', () => {
    expect(dedent('  a\n  b')).toBe('a\nb');
  });
  it('indent', () => {
    expect(indent('a\nb', '  ')).toBe('  a\n  b');
  });
});

describe('path', () => {
  it('expandHome', () => {
    expect(expandHome('~').startsWith('/')).toBe(true);
    expect(expandHome('~/x')).toContain('/x');
  });
  it('normalize', () => {
    expect(normalize('a/b/../c')).toBe('a/c');
  });
  it('isInside', () => {
    expect(isInside('/a', '/a/b')).toBe(true);
    expect(isInside('/a', '/b')).toBe(false);
  });
  it('isHidden', () => {
    expect(isHidden('.git')).toBe(true);
    expect(isHidden('src/index.ts')).toBe(false);
  });
  it('splitPath', () => {
    expect(splitPath('a/b/c')).toEqual(['a', 'b', 'c']);
  });
  it('isDangerousPath', () => {
    expect(isDangerousPath('/etc/passwd')).toBe(true);
    expect(isDangerousPath('/tmp/x')).toBe(false);
  });
  it('safeRelative', () => {
    expect(safeRelative('/tmp', '/tmp/x')).toBe('x');
  });
});

describe('math', () => {
  it('clamp', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(-1, 0, 10)).toBe(0);
  });
  it('mean', () => {
    expect(mean([1, 2, 3, 4])).toBe(2.5);
  });
  it('median', () => {
    expect(median([1, 2, 3, 4, 5])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });
  it('stddev', () => {
    expect(stddev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.0, 1);
  });
  it('percentile', () => {
    expect(percentile([1, 2, 3, 4, 5], 50)).toBe(3);
  });
  it('sum', () => {
    expect(sum([1, 2, 3])).toBe(6);
  });
});

describe('json', () => {
  it('safeStringify handles bigint', () => {
    expect(safeStringify(BigInt(1))).toContain('1n');
  });
  it('safeStringify handles circular', () => {
    const a: Record<string, unknown> = {};
    a.self = a;
    expect(safeStringify(a)).toContain('Circular');
  });
  it('safeParse', () => {
    expect(safeParse('1').ok).toBe(true);
    expect(safeParse('{').ok).toBe(false);
  });
  it('extractJsonObject', () => {
    expect(extractJsonObject('hello {"a":1} world')).toEqual({ a: 1 });
  });
  it('deepEqual', () => {
    expect(deepEqual({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] })).toBe(true);
    expect(deepEqual({ a: 1 }, { a: 2 })).toBe(false);
  });
  it('deepClone', () => {
    const a = { x: [1, { y: 2 }] };
    const b = deepClone(a);
    expect(b).toEqual(a);
    expect(b).not.toBe(a);
    expect(b.x).not.toBe(a.x);
  });
  it('deepMerge', () => {
    expect(deepMerge({ a: { b: 1 } }, { a: { c: 2 } })).toEqual({ a: { b: 1, c: 2 } });
  });
});

describe('compress', () => {
  it('roundtrip', () => {
    const text = 'x'.repeat(10000);
    const c = compress(text, 'gzip');
    expect(c.length).toBeLessThan(text.length);
    expect(decompress(c, 'gzip')).toBe(text);
  });
  it('brotli roundtrip', () => {
    const text = 'y'.repeat(5000);
    const c = compress(text, 'brotli');
    expect(decompress(c, 'brotli')).toBe(text);
  });
});

describe('env', () => {
  it('envInt', () => {
    process.env.DUET_TEST_INT = '42';
    expect(envInt('DUET_TEST_INT', 0)).toBe(42);
    delete process.env.DUET_TEST_INT;
  });
  it('envFloat', () => {
    process.env.DUET_TEST_F = '3.14';
    expect(envFloat('DUET_TEST_F', 0)).toBeCloseTo(3.14, 2);
    delete process.env.DUET_TEST_F;
  });
  it('envFlag', () => {
    process.env.DUET_TEST_B = 'true';
    expect(envFlag('DUET_TEST_B')).toBe(true);
    delete process.env.DUET_TEST_B;
  });
  it('envList', () => {
    process.env.DUET_TEST_L = 'a,b,c';
    expect(envList('DUET_TEST_L')).toEqual(['a', 'b', 'c']);
    delete process.env.DUET_TEST_L;
  });
});
