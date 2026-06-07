/**
 * Token tracking helpers. Tracks per-model and total counters.
 */

import type { Usage } from '../types.js';

export class TokenCounter {
  private totals: Record<string, Usage> = {};
  private grandTotal: Usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

  add(model: string, usage: Usage): void {
    if (!this.totals[model]) this.totals[model] = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
    this.totals[model]!.inputTokens += usage.inputTokens;
    this.totals[model]!.outputTokens += usage.outputTokens;
    this.totals[model]!.totalTokens += usage.totalTokens;
    if (usage.cacheReadTokens) {
      this.totals[model]!.cacheReadTokens = (this.totals[model]!.cacheReadTokens ?? 0) + usage.cacheReadTokens;
    }
    if (usage.cacheWriteTokens) {
      this.totals[model]!.cacheWriteTokens = (this.totals[model]!.cacheWriteTokens ?? 0) + usage.cacheWriteTokens;
    }
    this.grandTotal.inputTokens += usage.inputTokens;
    this.grandTotal.outputTokens += usage.outputTokens;
    this.grandTotal.totalTokens += usage.totalTokens;
  }

  total(): Usage {
    return { ...this.grandTotal };
  }

  byModel(): Record<string, Usage> {
    return { ...this.totals };
  }

  reset(): void {
    this.totals = {};
    this.grandTotal = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
  }
}

export function formatUsage(usage: Usage): string {
  const parts: string[] = [];
  parts.push(`↑${usage.inputTokens.toLocaleString()}`);
  parts.push(`↓${usage.outputTokens.toLocaleString()}`);
  if (usage.cacheReadTokens) parts.push(`↻${usage.cacheReadTokens.toLocaleString()}`);
  if (usage.cacheWriteTokens) parts.push(`⇡${usage.cacheWriteTokens.toLocaleString()}`);
  return parts.join(' ');
}
