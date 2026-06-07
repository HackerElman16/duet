/**
 * Debate strategy: N rounds where models oppose each other, then converge.
 * Default N=2. Each round: A speaks, B rebuts, A updates.
 */

import type { AgentRunOptions, AgentRunResult, ProviderMessage } from '../../types.js';
import type { Strategy, StrategyContext } from './index.js';
import { runAgentLoop } from '../loop.js';
import { initialMessages } from './index.js';

const POSITION_SYSTEM = `You are taking a strong, well-reasoned position. Argue for your view with concrete evidence.`;
const REBUTTAL_SYSTEM = `You are rebutting the opposing view. Identify specific weaknesses in the other side's argument. Be precise and fair.`;

export class DebateStrategy implements Strategy {
  readonly mode = 'debate' as const;
  private rounds = 2;

  constructor(private ctx: StrategyContext) {}

  buildSystemPrompt(base: string): string {
    return base;
  }

  async run(opts: AgentRunOptions, _ctx: StrategyContext): Promise<AgentRunResult> {
    const startedAt = Date.now();
    if (!this.ctx.secondaryProvider || !this.ctx.secondaryModel) {
      throw new Error('Debate mode requires a secondary provider and model');
    }
    opts.onEvent({ type: 'mode_change', mode: 'debate', detail: `${this.rounds} rounds` });

    let messages: ProviderMessage[] = initialMessages(opts.prompt, opts.system);
    let lastA = '';
    let lastB = '';
    const allSteps: import('../../types.js').AgentStep[] = [];

    for (let round = 0; round < this.rounds; round++) {
      if (opts.signal.aborted) break;
      opts.onEvent({ type: 'note', text: `Debate round ${round + 1}/${this.rounds}` });

      // A's turn
      const aMessages: ProviderMessage[] = round === 0
        ? messages
        : [
            ...messages,
            { role: 'assistant' as const, content: [{ type: 'text' as const, text: lastA }] },
            { role: 'user' as const, content: [{ type: 'text' as const, text: `Opposing view (B, round ${round}):\n${lastB}\n\nRebut specifically.` }] },
          ];
      const aResult = await runAgentLoop(aMessages, {
        provider: this.ctx.primaryProvider,
        model: this.ctx.primaryModel,
        registry: this.ctx.registry,
        context: this.ctx.context,
        tools: round === 0 ? this.ctx.tools : [],
        policy: this.ctx.policy,
        cwd: opts.cwd,
        maxIterations: 5,
        system: POSITION_SYSTEM,
        signal: opts.signal,
        onEvent: (e) => opts.onEvent({ ...e, model: `A/${this.ctx.primaryModel}` }),
        onAsk: async () => true,
      });
      lastA = aResult.finalText;
      allSteps.push(...aResult.steps);

      // B's turn
      const bMessages: ProviderMessage[] = [
        ...messages,
        { role: 'assistant', content: [{ type: 'text', text: lastA }] },
        { role: 'user', content: [{ type: 'text', text: `Opposing view (A, round ${round + 1}):\n${lastA}\n\nRespond with a strong counter-position.` }] },
      ];
      const bResult = await runAgentLoop(bMessages, {
        provider: this.ctx.secondaryProvider,
        model: this.ctx.secondaryModel,
        registry: this.ctx.registry,
        context: this.ctx.context,
        tools: [],
        policy: this.ctx.policy,
        cwd: opts.cwd,
        maxIterations: 5,
        system: REBUTTAL_SYSTEM,
        signal: opts.signal,
        onEvent: (e) => opts.onEvent({ ...e, model: `B/${this.ctx.secondaryModel}` }),
        onAsk: async () => true,
      });
      lastB = bResult.finalText;
      allSteps.push(...bResult.steps);
    }

    // Final convergence: primary model summarizes
    const finalMessages: ProviderMessage[] = [
      ...messages,
      { role: 'assistant', content: [{ type: 'text', text: lastA }] },
      { role: 'user', content: [{ type: 'text', text: `Opposing final view (B):\n${lastB}\n\nConverge: produce the best unified answer.` }] },
    ];
    const final = await runAgentLoop(finalMessages, {
      provider: this.ctx.primaryProvider,
      model: this.ctx.primaryModel,
      registry: this.ctx.registry,
      context: this.ctx.context,
      tools: this.ctx.tools,
      policy: this.ctx.policy,
      cwd: opts.cwd,
      maxIterations: 10,
      system: 'Produce a final, unified answer that takes the strongest points from both sides.',
      signal: opts.signal,
      onEvent: (e) => opts.onEvent({ ...e, model: 'final' }),
      onAsk: async () => true,
    });
    allSteps.push(...final.steps);

    const cost =
      this.ctx.primaryProvider.estimateCost(
        { inputTokens: 0, outputTokens: Math.ceil((lastA.length + final.finalText.length) / 4), totalTokens: Math.ceil((lastA.length + final.finalText.length) / 4) },
        this.ctx.primaryModel,
      ) +
      this.ctx.secondaryProvider.estimateCost(
        { inputTokens: 0, outputTokens: Math.ceil(lastB.length / 4), totalTokens: Math.ceil(lastB.length / 4) },
        this.ctx.secondaryModel,
      );

    return {
      finalText: final.finalText,
      steps: allSteps,
      usage: {
        inputTokens: 0,
        outputTokens: Math.ceil((lastA.length + lastB.length + final.finalText.length) / 4),
        totalTokens: Math.ceil((lastA.length + lastB.length + final.finalText.length) / 4),
      },
      costUsd: cost,
      mode: 'debate',
      startedAt, ok: true,
      endedAt: Date.now(),
    };
  }
}
