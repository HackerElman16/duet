/**
 * Solo strategy: a single model runs the full agentic loop. The simplest mode.
 */

import type { AgentEvent, AgentRunOptions, AgentRunResult } from '../../types.js';
import type { Strategy, StrategyContext } from './index.js';
import { runAgentLoop } from '../loop.js';
import { initialMessages } from './index.js';

export class SoloStrategy implements Strategy {
  readonly mode = 'solo' as const;

  constructor(private ctx: StrategyContext) {}

  buildSystemPrompt(base: string): string {
    return base;
  }

  async run(opts: AgentRunOptions, _ctx: StrategyContext): Promise<AgentRunResult> {
    const startedAt = Date.now();
    const messages = initialMessages(opts.prompt, opts.system);
    const result = await runAgentLoop(messages, {
      provider: this.ctx.primaryProvider,
      model: this.ctx.primaryModel,
      registry: this.ctx.registry,
      context: this.ctx.context,
      tools: this.ctx.tools,
      policy: this.ctx.policy,
      cwd: opts.cwd,
      maxIterations: 50,
      system: opts.system,
      signal: opts.signal,
      onEvent: opts.onEvent,
      onAsk: async (q) => {
        return new Promise<boolean>((resolve) => {
          opts.onEvent({ type: 'note', text: `ASK: ${q}` });
          // In production, this would block on user input. For now, default allow.
          resolve(true);
        });
      },
      onActivity: (text) => opts.onEvent({ type: 'note', text }),
    });
    const costUsd = this.ctx.primaryProvider.estimateCost(result.totalUsage, this.ctx.primaryModel);
    return {
      finalText: result.finalText,
      steps: result.steps,
      usage: result.totalUsage,
      costUsd,
      mode: 'solo',
      startedAt, ok: true,
      endedAt: Date.now(),
    };
  }
}
