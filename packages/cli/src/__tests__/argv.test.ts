/**
 * Tests for argv parsing.
 */

import { describe, it, expect } from 'vitest';
import { buildProgram } from '../argv.js';

describe('argv', () => {
  it('parses basic options', () => {
    const p = buildProgram();
    p.parse(['node', 'duet', '--mode', 'duet', '--provider', 'anthropic'], { from: 'node' });
    const o = p.opts();
    expect(o.mode).toBe('duet');
    expect(o.provider).toBe('anthropic');
  });

  it('parses -p', () => {
    const p = buildProgram();
    p.parse(['node', 'duet', '-p', 'hello world'], { from: 'node' });
    expect(p.opts().prompt).toBe('hello world');
  });

  it('parses numeric options', () => {
    const p = buildProgram();
    p.parse(['node', 'duet', '--max-tokens', '1000', '--max-cost', '1.5'], { from: 'node' });
    expect(p.opts().maxTokens).toBe(1000);
    expect(p.opts().maxCost).toBe(1.5);
  });

  it('rejects invalid mode', () => {
    const p = buildProgram();
    expect(() => p.parse(['node', 'duet', '--mode', 'bogus'], { from: 'node' })).toThrow();
  });
});
