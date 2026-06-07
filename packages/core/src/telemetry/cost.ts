/**
 * Telemetry: track token usage, costs, and budget status. The agent loop
 * emits usage events; the telemetry layer aggregates them.
 */

import type { Usage } from '../types.js';

export interface CostEntry {
  model: string;
  provider: string;
  usage: Usage;
  costUsd: number;
  ts: number;
}

export class CostTracker {
  private entries: CostEntry[] = [];
  private estimator: (usage: Usage, model: string) => number;
  private modelPrefix: (model: string) => string;

  constructor(opts: {
    estimator: (usage: Usage, model: string) => number;
    modelPrefix: (model: string) => string;
  }) {
    this.estimator = opts.estimator;
    this.modelPrefix = opts.modelPrefix;
  }

  record(provider: string, model: string, usage: Usage): CostEntry {
    const cost = this.estimator(usage, model);
    const entry: CostEntry = { provider, model, usage, costUsd: cost, ts: Date.now() };
    this.entries.push(entry);
    return entry;
  }

  total(): { tokens: Usage; costUsd: number } {
    return this.entries.reduce(
      (acc, e) => ({
        tokens: {
          inputTokens: acc.tokens.inputTokens + e.usage.inputTokens,
          outputTokens: acc.tokens.outputTokens + e.usage.outputTokens,
          totalTokens: acc.tokens.totalTokens + e.usage.totalTokens,
          cacheReadTokens: (acc.tokens.cacheReadTokens ?? 0) + (e.usage.cacheReadTokens ?? 0),
          cacheWriteTokens: (acc.tokens.cacheWriteTokens ?? 0) + (e.usage.cacheWriteTokens ?? 0),
        },
        costUsd: acc.costUsd + e.costUsd,
      }),
      { tokens: { inputTokens: 0, outputTokens: 0, totalTokens: 0 } as Usage, costUsd: 0 },
    );
  }

  byModel(): Record<string, { tokens: Usage; costUsd: number; count: number }> {
    const out: Record<string, { tokens: Usage; costUsd: number; count: number }> = {};
    for (const e of this.entries) {
      const k = `${e.provider}/${e.model}`;
      if (!out[k]) {
        out[k] = { tokens: { inputTokens: 0, outputTokens: 0, totalTokens: 0 }, costUsd: 0, count: 0 };
      }
      out[k]!.tokens = {
        inputTokens: out[k]!.tokens.inputTokens + e.usage.inputTokens,
        outputTokens: out[k]!.tokens.outputTokens + e.usage.outputTokens,
        totalTokens: out[k]!.tokens.totalTokens + e.usage.totalTokens,
      };
      out[k]!.costUsd += e.costUsd;
      out[k]!.count += 1;
    }
    return out;
  }

  recent(n = 20): CostEntry[] {
    return this.entries.slice(-n);
  }

  reset(): void {
    this.entries = [];
  }

  entriesList(): CostEntry[] {
    return this.entries.slice();
  }
}
