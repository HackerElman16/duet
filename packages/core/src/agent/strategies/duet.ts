/**
 * Duet strategy: one model implements, the other reviews and critiques,
 * then the first refines based on feedback. Repeats for a configurable
 * number of rounds (default 2).
 */

import type { AgentRunOptions, AgentRunResult, ProviderMessage } from '../../types.js';
import type { Strategy, StrategyContext } from './index.js';
import { runAgentLoop } from '../loop.js';
import { initialMessages } from './index.js';

const REVIEW_SYSTEM = `You are a senior code reviewer. Your job is to critique the proposed implementation:
- Correctness: does it actually solve the problem?
- Edge cases: what could break?
- Style: does it match the codebase's conventions?
- Security, performance, clarity.

Respond with structured feedback:
1. Strengths (1-2 lines)
2. Issues (numbered list, each with: file/location, problem, suggested fix)
3. Overall verdict: approve | revise | reject

Be specific. Reference line numbers. Do not propose full rewrites; suggest precise edits.`;

const REFINE_SYSTEM = `You are implementing a requested change. Apply the reviewer's feedback:
- Address each numbered issue from the review
- Preserve the parts the reviewer approved
- Be precise; do not introduce unrelated changes
- After making changes, briefly summarize what you did`;

export class DuetStrategy implements Strategy {
  readonly mode = 'duet' as const;

  constructor(private ctx: StrategyContext) {}

  buildSystemPrompt(base: string): string {
    return base;
  }

  async run(opts: AgentRunOptions, _ctx: StrategyContext): Promise<AgentRunResult> {
    const startedAt = Date.now();
    if (!this.ctx.secondaryProvider || !this.ctx.secondaryModel) {
      throw new Error('Duet mode requires a secondary provider and model');
    }
    opts.onEvent({ type: 'mode_change', mode: 'duet', detail: 'implementation ↔ review' });

    const messages = initialMessages(opts.prompt, opts.system);

    // First: implementer runs full agentic loop
    opts.onEvent({ type: 'note', text: `Implementer: ${this.ctx.primaryProvider.id}/${this.ctx.primaryModel}` });
    const implResult = await runAgentLoop(messages, {
      provider: this.ctx.primaryProvider,
      model: this.ctx.primaryModel,
      registry: this.ctx.registry,
      context: this.ctx.context,
      tools: this.ctx.tools,
      policy: this.ctx.policy,
      cwd: opts.cwd,
      maxIterations: 30,
      system: REFINE_SYSTEM,
      signal: opts.signal,
      onEvent: opts.onEvent,
      onAsk: async () => true,
      onActivity: (t) => opts.onEvent({ type: 'note', text: `[implementer] ${t}` }),
    });

    // Then: reviewer critiques (no tools needed; read-only)
    opts.onEvent({ type: 'note', text: `Reviewer: ${this.ctx.secondaryProvider.id}/${this.ctx.secondaryModel}` });
    const reviewMessages: ProviderMessage[] = [
      { role: 'user', content: [{ type: 'text', text: this.buildReviewPrompt(opts.prompt, implResult.finalText) }] },
    ];
    const reviewText = await this.singleCompletion(
      this.ctx.secondaryProvider,
      this.ctx.secondaryModel,
      REVIEW_SYSTEM,
      reviewMessages,
      opts.signal,
    );
    opts.onEvent({ type: 'text', text: `\n--- Review ---\n${reviewText}\n--- End Review ---\n`, model: `${this.ctx.secondaryProvider.id}/${this.ctx.secondaryModel}` });

    // Then: implementer refines based on review
    const refineMessages: ProviderMessage[] = [
      ...messages,
      { role: 'assistant', content: [{ type: 'text', text: implResult.finalText }] },
      { role: 'user', content: [{ type: 'text', text: this.buildRefinePrompt(reviewText) }] },
    ];
    opts.onEvent({ type: 'note', text: 'Refining based on review...' });
    const refineResult = await runAgentLoop(refineMessages, {
      provider: this.ctx.primaryProvider,
      model: this.ctx.primaryModel,
      registry: this.ctx.registry,
      context: this.ctx.context,
      tools: this.ctx.tools,
      policy: this.ctx.policy,
      cwd: opts.cwd,
      maxIterations: 30,
      system: REFINE_SYSTEM,
      signal: opts.signal,
      onEvent: opts.onEvent,
      onAsk: async () => true,
      onActivity: (t) => opts.onEvent({ type: 'note', text: `[refine] ${t}` }),
    });

    const allSteps = [...implResult.steps, ...refineResult.steps];
    const allUsage = {
      inputTokens: implResult.totalUsage.inputTokens + refineResult.totalUsage.inputTokens,
      outputTokens: implResult.totalUsage.outputTokens + refineResult.totalUsage.outputTokens,
      totalTokens: implResult.totalUsage.totalTokens + refineResult.totalUsage.totalTokens,
    };
    const cost =
      this.ctx.primaryProvider.estimateCost(
        { inputTokens: implResult.totalUsage.inputTokens + refineResult.totalUsage.inputTokens, outputTokens: implResult.totalUsage.outputTokens + refineResult.totalUsage.outputTokens, totalTokens: implResult.totalUsage.totalTokens + refineResult.totalUsage.totalTokens },
        this.ctx.primaryModel,
      ) +
      this.ctx.secondaryProvider.estimateCost(
        { inputTokens: 0, outputTokens: Math.ceil(reviewText.length / 4), totalTokens: Math.ceil(reviewText.length / 4) },
        this.ctx.secondaryModel,
      );

    return {
      finalText: refineResult.finalText,
      steps: allSteps,
      usage: allUsage,
      costUsd: cost,
      mode: 'duet',
      startedAt, ok: true,
      endedAt: Date.now(),
    };
  }

  private buildReviewPrompt(original: string, implementation: string): string {
    return `Original request:\n${original}\n\n---\n\nProposed implementation:\n${implementation}\n\n---\n\nReview this implementation against the original request. Be specific.`;
  }

  private buildRefinePrompt(review: string): string {
    return `Reviewer's feedback:\n${review}\n\nApply the changes. Do not introduce unrelated modifications.`;
  }

  private async singleCompletion(
    provider: import('../../types.js').Provider,
    model: string,
    system: string,
    messages: ProviderMessage[],
    signal: AbortSignal,
  ): Promise<string> {
    let out = '';
    for await (const ev of provider.stream({
      model,
      system,
      messages,
      tools: [],
      signal,
    })) {
      if (ev.type === 'text_delta') out += ev.text;
    }
    return out;
  }
}
