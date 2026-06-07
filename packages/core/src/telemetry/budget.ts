/**
 * Budget enforcement. Tracks usage against configured limits, returns
 * status, and throws BudgetExceededError when limits are crossed.
 */

import type { BudgetStatus, Usage } from '../types.js';
import { BudgetExceededError } from '../errors/index.js';

export interface BudgetConfig {
  maxTokens?: number;
  maxCostUsd?: number;
  warningThreshold?: number; // default 0.8
}

export class Budget {
  private config: BudgetConfig;
  private usedTokens = 0;
  private usedCost = 0;

  constructor(config: BudgetConfig = {}) {
    this.config = { warningThreshold: 0.8, ...config };
  }

  setLimits(c: BudgetConfig): void {
    this.config = { ...this.config, ...c };
  }

  record(usage: Usage, costUsd: number): void {
    this.usedTokens += usage.inputTokens + usage.outputTokens;
    this.usedCost += costUsd;
  }

  status(): BudgetStatus {
    const maxTokens = this.config.maxTokens;
    const maxCost = this.config.maxCostUsd;
    const percentTokens = maxTokens ? this.usedTokens / maxTokens : 0;
    const percentCost = maxCost ? this.usedCost / maxCost : 0;
    const percent = Math.max(percentTokens, percentCost);
    const warn = this.config.warningThreshold ?? 0.8;
    let warning: BudgetStatus['warning'] = 'ok';
    if (percent >= 1) warning = 'exceeded';
    else if (percent >= warn) warning = 'approaching';

    return {
      usedTokens: this.usedTokens,
      usedCostUsd: this.usedCost,
      limitTokens: maxTokens,
      limitCostUsd: maxCost,
      remainingTokens: maxTokens ? Math.max(0, maxTokens - this.usedTokens) : undefined,
      remainingCostUsd: maxCost ? Math.max(0, maxCost - this.usedCost) : undefined,
      percentUsed: percent,
      warning,
    };
  }

  check(): void {
    const s = this.status();
    if (s.warning === 'exceeded') {
      if (s.limitCostUsd && s.usedCostUsd > s.limitCostUsd) {
        throw new BudgetExceededError('cost', s.limitCostUsd, s.usedCostUsd);
      }
      if (s.limitTokens && s.usedTokens > s.limitTokens) {
        throw new BudgetExceededError('tokens', s.limitTokens, s.usedTokens);
      }
    }
  }

  reset(): void {
    this.usedTokens = 0;
    this.usedCost = 0;
  }
}
