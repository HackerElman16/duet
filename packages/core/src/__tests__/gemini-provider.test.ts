/**
 * Tests for the Gemini provider.
 */

import { describe, it, expect } from 'vitest';
import { GeminiProvider } from '../providers/gemini.js';

describe('GeminiProvider', () => {
  it('exposes Gemini models', () => {
    const p = new GeminiProvider({ apiKey: 'test' });
    expect(p.id).toBe('gemini');
    expect(p.listModels().length).toBeGreaterThan(0);
    const flash = p.listModels().find((m) => m.id === 'gemini-3.5-flash');
    expect(flash).toBeDefined();
    expect(flash!.contextWindow).toBeGreaterThan(100_000);
  });

  it('estimates cost', () => {
    const p = new GeminiProvider({ apiKey: 'test' });
    const c = p.estimateCost({ inputTokens: 1_000_000, outputTokens: 1_000_000 }, 'gemini-3.5-flash');
    expect(c).toBeCloseTo(0.075 + 0.3);
  });
});
