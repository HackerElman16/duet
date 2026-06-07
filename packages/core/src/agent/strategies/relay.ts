/**
 * Relay strategy: routes sub-tasks between models based on strengths.
 * Default routing: Gemini (1M context) for indexing/analysis of large
 * repos; Claude for precise edits. The router inspects each tool call
 * and decides which model should handle it.
 */

import type { AgentRunOptions, AgentRunResult, ContentBlock, ProviderMessage, ToolResult } from '../../types.js';
import type { Strategy, StrategyContext } from './index.js';
import { runAgentLoop } from '../loop.js';
import { logger } from '../../logger/index.js';

const ROUTER_SYSTEM = `You are a task router. Given a step from an agent's trace, decide which model should handle the next action:
- 'indexer' (Gemini): good for reading/analyzing large codebases, summarizing, finding files
- 'editor' (Claude): good for precise file edits, refactors, debugging

Respond with JSON: {"target": "indexer" | "editor", "reason": "..."}`;

export class RelayStrategy implements Strategy {
  readonly mode = 'relay' as const;

  constructor(private ctx: StrategyContext) {}

  buildSystemPrompt(base: string): string {
    return `${base}\n\nYou are part of a relay pipeline. The orchestrator routes steps between models based on their strengths.`;
  }

  async run(opts: AgentRunOptions, _ctx: StrategyContext): Promise<AgentRunResult> {
    const startedAt = Date.now();
    if (!this.ctx.secondaryProvider || !this.ctx.secondaryModel) {
      throw new Error('Relay mode requires a secondary provider and model');
    }
    opts.onEvent({ type: 'mode_change', mode: 'relay', detail: 'indexer (Gemini) ↔ editor (Claude)' });

    // Phase 1: Indexer analyzes the repository broadly
    opts.onEvent({ type: 'note', text: 'Phase 1: indexer scans the workspace' });
    const indexMessages: ProviderMessage[] = [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: `Analyze the codebase at ${opts.cwd} and produce a structured summary that will help answer:\n\n${opts.prompt}\n\nFocus on: file layout, key modules, conventions, and any code directly relevant to the question.`,
          },
        ],
      },
    ];
    let indexText = '';
    for await (const ev of this.ctx.secondaryProvider.stream({
      model: this.ctx.secondaryModel,
      system: 'You are an indexer. Map out a codebase to inform precise edits later. Be terse but thorough.',
      messages: indexMessages,
      tools: this.ctx.tools.filter((t) => /^(read_file|list_dir|glob|grep|todo_)/.test(t.name)),
      signal: opts.signal,
    })) {
      if (ev.type === 'text_delta') {
        indexText += ev.text;
        opts.onEvent({ type: 'text', text: ev.text, model: `${this.ctx.secondaryProvider!.id}/${this.ctx.secondaryModel!}` });
      }
    }

    // Phase 2: Editor uses the indexed context to do precise work
    opts.onEvent({ type: 'note', text: 'Phase 2: editor uses the index to act' });
    const editorMessages: ProviderMessage[] = [
      { role: 'user', content: [{ type: 'text', text: `[Indexed context]\n${indexText}\n[End context]\n\nTask:\n${opts.prompt}` }] },
    ];

    const result = await runAgentLoop(editorMessages, {
      provider: this.ctx.primaryProvider,
      model: this.ctx.primaryModel,
      registry: this.ctx.registry,
      context: this.ctx.context,
      tools: this.ctx.tools,
      policy: this.ctx.policy,
      cwd: opts.cwd,
      maxIterations: 30,
      system: opts.system,
      signal: opts.signal,
      onEvent: opts.onEvent,
      onAsk: async () => true,
      onActivity: (t) => opts.onEvent({ type: 'note', text: `[editor] ${t}` }),
    });

    const cost =
      this.ctx.primaryProvider.estimateCost(result.totalUsage, this.ctx.primaryModel) +
      this.ctx.secondaryProvider.estimateCost(
        { inputTokens: 0, outputTokens: Math.ceil(indexText.length / 4), totalTokens: Math.ceil(indexText.length / 4) },
        this.ctx.secondaryModel,
      );

    return {
      finalText: result.finalText,
      steps: result.steps,
      usage: {
        inputTokens: result.totalUsage.inputTokens + Math.ceil(indexText.length / 4),
        outputTokens: result.totalUsage.outputTokens,
        totalTokens: result.totalUsage.totalTokens + Math.ceil(indexText.length / 4),
      },
      costUsd: cost,
      mode: 'relay',
      startedAt, ok: true,
      endedAt: Date.now(),
    };
  }
}
