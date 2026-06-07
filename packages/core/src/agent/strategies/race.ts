/**
 * Race strategy: both models answer the same prompt in parallel. The UI
 * shows both side by side; the user picks the winner.
 */

import type { AgentRunOptions, AgentRunResult, ProviderMessage } from '../../types.js';
import type { Strategy, StrategyContext } from './index.js';
import { runAgentLoop } from '../loop.js';
import { initialMessages } from './index.js';

export class RaceStrategy implements Strategy {
  readonly mode = 'race' as const;

  constructor(private ctx: StrategyContext) {}

  buildSystemPrompt(base: string): string {
    return base;
  }

  async run(opts: AgentRunOptions, _ctx: StrategyContext): Promise<AgentRunResult> {
    const startedAt = Date.now();
    if (!this.ctx.secondaryProvider || !this.ctx.secondaryModel) {
      throw new Error('Race mode requires a secondary provider and model');
    }
    opts.onEvent({ type: 'mode_change', mode: 'race', detail: 'parallel answers' });

    const messages = initialMessages(opts.prompt, opts.system);

    const onEvent1 = (e: import('../../types.js').AgentEvent): void => {
      if (e.type === 'text' || e.type === 'thinking' || e.type === 'tool_call' || e.type === 'tool_result') {
        opts.onEvent({ ...e, model: `${this.ctx.primaryProvider.id}/${this.ctx.primaryModel}` });
      } else {
        opts.onEvent(e);
      }
    };
    const onEvent2 = (e: import('../../types.js').AgentEvent): void => {
      if (e.type === 'text' || e.type === 'thinking' || e.type === 'tool_call' || e.type === 'tool_result') {
        opts.onEvent({ ...e, model: `${this.ctx.secondaryProvider!.id}/${this.ctx.secondaryModel}` });
      } else {
        opts.onEvent(e);
      }
    };

    const [a, b] = await Promise.all([
      runAgentLoop(messages, {
        provider: this.ctx.primaryProvider,
        model: this.ctx.primaryModel,
        registry: this.ctx.registry,
        context: this.ctx.context,
        tools: this.ctx.tools,
        policy: this.ctx.policy,
        cwd: opts.cwd,
        maxIterations: 20,
        system: opts.system,
        signal: opts.signal,
        onEvent: onEvent1,
        onAsk: async () => true,
        onActivity: (t) => opts.onEvent({ type: 'note', text: `[A] ${t}` }),
      }),
      runAgentLoop(messages, {
        provider: this.ctx.secondaryProvider,
        model: this.ctx.secondaryModel,
        registry: this.ctx.registry,
        context: this.ctx.context,
        tools: this.ctx.tools,
        policy: this.ctx.policy,
        cwd: opts.cwd,
        maxIterations: 20,
        system: opts.system,
        signal: opts.signal,
        onEvent: onEvent2,
        onAsk: async () => true,
        onActivity: (t) => opts.onEvent({ type: 'note', text: `[B] ${t}` }),
      }),
    ]);

    opts.onEvent({
      type: 'note',
      text: `Race finished. Pick a winner:\n  A: ${this.ctx.primaryProvider.id}/${this.ctx.primaryModel}\n  B: ${this.ctx.secondaryProvider.id}/${this.ctx.secondaryModel}`,
    });

    // Without an interactive selection, default to the longer (typically more thorough) answer.
    const pickA = a.finalText.length >= b.finalText.length;
    const winner = pickA ? a : b;
    const loser = pickA ? b : a;
    const winnerModel = pickA
      ? `${this.ctx.primaryProvider.id}/${this.ctx.primaryModel}`
      : `${this.ctx.secondaryProvider.id}/${this.ctx.secondaryModel}`;
    opts.onEvent({ type: 'note', text: `Selected ${winnerModel} (length-based)` });

    const cost =
      this.ctx.primaryProvider.estimateCost(a.totalUsage, this.ctx.primaryModel) +
      this.ctx.secondaryProvider.estimateCost(b.totalUsage, this.ctx.secondaryModel!);

    return {
      finalText: winner.finalText,
      steps: [...a.steps, ...b.steps],
      usage: {
        inputTokens: a.totalUsage.inputTokens + b.totalUsage.inputTokens,
        outputTokens: a.totalUsage.outputTokens + b.totalUsage.outputTokens,
        totalTokens: a.totalUsage.totalTokens + b.totalUsage.totalTokens,
      },
      costUsd: cost,
      mode: 'race',
      startedAt, ok: true,
      endedAt: Date.now(),
    };
  }
}
