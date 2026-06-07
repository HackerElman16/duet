/**
 * Tests for budget and cost tracking.
 */

import { describe, it, expect } from 'vitest';
import { CostTracker } from '../telemetry/cost.js';
import { TokenCounter, formatUsage } from '../telemetry/tokens.js';
import { Budget } from '../telemetry/budget.js';
import { StatsAggregator } from '../telemetry/stats.js';

describe('telemetry', () => {
  it('CostTracker records and totals', () => {
    const t = new CostTracker({ estimator: (u) => u.inputTokens * 0.000003, modelPrefix: (m) => m });
    t.record('anthropic', 'claude-sonnet-4-6', { inputTokens: 1000, outputTokens: 500 });
    t.record('anthropic', 'claude-sonnet-4-6', { inputTokens: 2000, outputTokens: 1000 });
    const total = t.total();
    expect(total.tokens.inputTokens).toBe(3000);
    expect(total.tokens.outputTokens).toBe(1500);
    expect(total.costUsd).toBeCloseTo(0.009);
  });

  it('byModel groups entries', () => {
    const t = new CostTracker({ estimator: () => 1, modelPrefix: (m) => m });
    t.record('anthropic', 'a', { inputTokens: 1, outputTokens: 1 });
    t.record('gemini', 'b', { inputTokens: 1, outputTokens: 1 });
    const by = t.byModel();
    expect(by['anthropic/a']!.count).toBe(1);
    expect(by['gemini/b']!.count).toBe(1);
  });

  it('TokenCounter aggregates', () => {
    const c = new TokenCounter();
    c.add('m1', { inputTokens: 100, outputTokens: 50 });
    c.add('m1', { inputTokens: 200, outputTokens: 100 });
    const t = c.total();
    expect(t.inputTokens).toBe(300);
    expect(t.outputTokens).toBe(150);
  });

  it('formatUsage', () => {
    expect(formatUsage({ inputTokens: 100, outputTokens: 50 })).toContain('↑100');
    expect(formatUsage({ inputTokens: 100, outputTokens: 50, cacheReadTokens: 30 })).toContain('↻30');
  });

  it('Budget reports status', () => {
    const b = new Budget({ maxTokens: 1000, maxCostUsd: 1, warningThreshold: 0.8 });
    b.record({ inputTokens: 500, outputTokens: 400 }, 0.5);
    const s = b.status();
    expect(s.usedTokens).toBe(900);
    expect(s.warning).toBe('approaching');
  });

  it('Budget reports exceeded', () => {
    const b = new Budget({ maxTokens: 100 });
    b.record({ inputTokens: 200, outputTokens: 0 }, 0);
    expect(b.status().warning).toBe('exceeded');
    expect(() => b.check()).toThrow();
  });

  it('StatsAggregator', () => {
    const t = new CostTracker({ estimator: () => 0.5, modelPrefix: (m) => m });
    t.record('anthropic', 'a', { inputTokens: 1, outputTokens: 1 });
    t.record('gemini', 'b', { inputTokens: 1, outputTokens: 1 });
    const s = new StatsAggregator(t);
    s.recordMessage();
    s.recordMessage();
    const sum = s.summary();
    expect(sum.totalMessages).toBe(2);
    expect(sum.totalCost).toBe(1);
    expect(sum.topModel).toBeDefined();
  });
});
