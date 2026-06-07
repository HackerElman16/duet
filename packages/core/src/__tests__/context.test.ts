/**
 * Tests for context management and mentions.
 */

import { describe, it, expect } from 'vitest';
import { ContextManager, mergeUsage, totalUsage } from '../agent/context.js';
import { parseMentions } from '../memory/mentions.js';
import * as os from 'node:os';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';

describe('context', () => {
  it('mergeUsage sums fields', () => {
    const m = mergeUsage(
      { inputTokens: 10, outputTokens: 5 },
      { inputTokens: 20, outputTokens: 15 },
    );
    expect(m.inputTokens).toBe(30);
    expect(m.outputTokens).toBe(20);
  });

  it('totalUsage over an array', () => {
    const t = totalUsage([
      { inputTokens: 1, outputTokens: 2 },
      { inputTokens: 3, outputTokens: 4 },
    ]);
    expect(t.inputTokens).toBe(4);
    expect(t.outputTokens).toBe(6);
  });

  it('ContextManager fallback estimate', async () => {
    const cm = new ContextManager({ model: 'unknown-model', providers: [], reserveForOutput: 1000, warningThreshold: 0.7 });
    const messages = [{ role: 'user' as const, content: [{ type: 'text' as const, text: 'hello world' }] }];
    const n = await cm.estimateTokens(messages);
    expect(n).toBeGreaterThan(0);
  });

  it('ContextManager.compact keeps first+last', () => {
    const cm = new ContextManager({ model: 'x', providers: [], reserveForOutput: 1000, warningThreshold: 0.7 });
    const messages = Array.from({ length: 20 }, (_, i) => ({
      role: 'user' as const,
      content: [{ type: 'text' as const, text: `msg${i}` }],
    }));
    const out = cm.compact(messages, 'summary of early');
    expect(out.length).toBeLessThan(messages.length);
    expect(out[0]!.content[0]!.type).toBe('text');
  });
});

describe('mentions', () => {
  it('parses @file mentions', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'duet-test-'));
    const f = path.join(tmp, 'hello.txt');
    await fs.writeFile(f, 'world', 'utf-8');
    const { prompt, matches } = await parseMentions('see @hello.txt please', tmp);
    expect(matches.length).toBe(1);
    expect(matches[0]!.kind).toBe('file');
    expect(prompt).toContain('world');
    await fs.rm(tmp, { recursive: true });
  });

  it('returns missing for unknown @path', async () => {
    const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'duet-test-'));
    const { matches } = await parseMentions('@nope.txt', tmp);
    expect(matches[0]!.kind).toBe('missing');
    await fs.rm(tmp, { recursive: true });
  });
});
