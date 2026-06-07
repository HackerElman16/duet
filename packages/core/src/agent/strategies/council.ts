/**
 * Council strategy: both models propose a solution, a third (judge) call
 * synthesizes the final answer.
 */

import type { AgentRunOptions, AgentRunResult, ProviderMessage } from '../../types.js';
import type { Strategy, StrategyContext } from './index.js';
import { runAgentLoop } from '../loop.js';
import { initialMessages } from './index.js';

const JUDGE_SYSTEM = `You are a judge synthesizing two proposed solutions into a single best answer.
- Take the strengths of each
- Reconcile their disagreements by explaining the trade-off
- Produce a final, definitive response
- Do not defer back to the user`;

export class CouncilStrategy implements Strategy {
  readonly mode = 'council' as const;

  constructor(private ctx: StrategyContext) {}

  buildSystemPrompt(base: string): string {
    return base;
  }

  async run(opts: AgentRunOptions, _ctx: StrategyContext): Promise<AgentRunResult> {
    const startedAt = Date.now();
    if (!this.ctx.secondaryProvider || !this.ctx.secondaryModel) {
      throw new Error('Council mode requires a secondary provider and model');
    }
    if (!this.ctx.judgeProvider || !this.ctx.judgeModel) {
      // Fall back to primary as judge
      this.ctx.judgeProvider = this.ctx.primaryProvider;
      this.ctx.judgeModel = this.ctx.primaryModel;
    }
    opts.onEvent({ type: 'mode_change', mode: 'council', detail: 'two proposals → judge synthesizes' });

    const messages = initialMessages(opts.prompt, opts.system);

    const onEvent1 = (e: import('../../types.js').AgentEvent): void => {
      opts.onEvent({ ...e, model: `${this.ctx.primaryProvider.id}/${this.ctx.primaryModel}` });
    };
    const onEvent2 = (e: import('../../types.js').AgentEvent): void => {
      opts.onEvent({ ...e, model: `${this.ctx.secondaryProvider!.id}/${this.ctx.secondaryModel}` });
    };

    opts.onEvent({ type: 'note', text: 'Council: collecting two proposals in parallel' });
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

    opts.onEvent({ type: 'note', text: 'Judge: synthesizing final answer' });
    const judgeMessages: ProviderMessage[] = [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: this.buildJudgePrompt(opts.prompt, a.finalText, b.finalText),
          },
        ],
      },
    ];

    let judgeText = '';
    for await (const ev of this.ctx.judgeProvider.stream({
      model: this.ctx.judgeModel,
      system: JUDGE_SYSTEM,
      messages: judgeMessages,
      tools: [],
      signal: opts.signal,
    })) {
      if (ev.type === 'text_delta') {
        judgeText += ev.text;
        opts.onEvent({ type: 'text', text: ev.text, model: 'judge' });
      }
    }

    const cost =
      this.ctx.primaryProvider.estimateCost(a.totalUsage, this.ctx.primaryModel) +
      this.ctx.secondaryProvider.estimateCost(b.totalUsage, this.ctx.secondaryModel!) +
      this.ctx.judgeProvider.estimateCost(
        { inputTokens: 0, outputTokens: Math.ceil(judgeText.length / 4), totalTokens: Math.ceil(judgeText.length / 4) },
        this.ctx.judgeModel,
      );

    return {
      finalText: judgeText,
      steps: [...a.steps, ...b.steps],
      usage: {
        inputTokens: a.totalUsage.inputTokens + b.totalUsage.inputTokens,
        outputTokens: a.totalUsage.outputTokens + b.totalUsage.outputTokens + Math.ceil(judgeText.length / 4),
        totalTokens: a.totalUsage.totalTokens + b.totalUsage.totalTokens + Math.ceil(judgeText.length / 4),
      },
      costUsd: cost,
      mode: 'council',
      startedAt, ok: true,
      endedAt: Date.now(),
    };
  }

  private buildJudgePrompt(question: string, a: string, b: string): string {
    return `Original question:\n${question}\n\n---\n\nProposal A:\n${a}\n\n---\n\nProposal B:\n${b}\n\n---\n\nSynthesize the best final answer.`;
  }
}
