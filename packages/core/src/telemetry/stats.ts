/**
 * Stats: aggregate per-session and per-day metrics for the StatsView.
 */

import type { CostEntry } from './cost.js';
import { CostTracker } from './cost.js';

export interface DailyStats {
  date: string;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  messages: number;
}

export class StatsAggregator {
  private tracker: CostTracker;
  private messages = 0;

  constructor(tracker: CostTracker) {
    this.tracker = tracker;
  }

  recordMessage(): void {
    this.messages += 1;
  }

  dailyBreakdown(): DailyStats[] {
    const byDay: Record<string, DailyStats> = {};
    for (const e of this.tracker.entriesList()) {
      const d = new Date(e.ts).toISOString().slice(0, 10);
      if (!byDay[d]) {
        byDay[d] = { date: d, tokensIn: 0, tokensOut: 0, costUsd: 0, messages: 0 };
      }
      byDay[d]!.tokensIn += e.usage.inputTokens;
      byDay[d]!.tokensOut += e.usage.outputTokens;
      byDay[d]!.costUsd += e.costUsd;
    }
    return Object.values(byDay).sort((a, b) => a.date.localeCompare(b.date));
  }

  summary(): {
    totalMessages: number;
    totalCost: number;
    avgCostPerMessage: number;
    topModel: string | undefined;
  } {
    const total = this.tracker.total();
    const byModel = this.tracker.byModel();
    const top = Object.entries(byModel).sort((a, b) => b[1].costUsd - a[1].costUsd)[0];
    return {
      totalMessages: this.messages,
      totalCost: total.costUsd,
      avgCostPerMessage: this.messages > 0 ? total.costUsd / this.messages : 0,
      topModel: top?.[0],
    };
  }
}
