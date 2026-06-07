/**
 * Orchestrator: dispatch to the right strategy, manage message history,
 * tool registry, and context. This is the public API for running a turn.
 */

import type {
  AgentEvent,
  AgentMode,
  AgentRunOptions,
  AgentRunResult,
  Provider,
  ProviderId,
  ToolSpec,
} from '../types.js';
import { ToolRegistry } from '../tools/types.js';
import { ContextManager } from './context.js';
import { PermissionPolicy } from '../types.js';
import { getStrategy, StrategyContext, initialMessages } from './strategies/index.js';
import { logger } from '../logger/index.js';

export interface OrchestratorConfig {
  providers: Provider[];
  registry: ToolRegistry;
  policy: PermissionPolicy;
  primary: { provider: ProviderId; model: string };
  secondary?: { provider: ProviderId; model: string };
  judge?: { provider: ProviderId; model: string };
}

export class Orchestrator {
  private config: OrchestratorConfig;
  private history: import('../types.js').ProviderMessage[] = [];
  private context: ContextManager;
  private tools: ToolSpec[];

  constructor(config: OrchestratorConfig) {
    this.config = config;
    this.tools = config.registry.specs();
    this.context = new ContextManager({
      model: config.primary.model,
      providers: config.providers,
      reserveForOutput: 8_000,
      warningThreshold: 0.7,
    });
  }

  getHistory(): import('../types.js').ProviderMessage[] {
    return this.history.slice();
  }

  setHistory(messages: import('../types.js').ProviderMessage[]): void {
    this.history = messages.slice();
  }

  getContextManager(): ContextManager {
    return this.context;
  }

  getTools(): ToolSpec[] {
    return this.tools;
  }

  getRegistry(): ToolRegistry {
    return this.config.registry;
  }

  getPolicy(): PermissionPolicy {
    return this.config.policy;
  }

  setPolicy(policy: PermissionPolicy): void {
    this.config.policy = policy;
  }

  getProviderFor(id: ProviderId): Provider {
    const p = this.config.providers.find((x) => x.id === id);
    if (!p) throw new Error(`Provider not available: ${id}`);
    return p;
  }

  async runTurn(opts: {
    prompt: string;
    mode?: AgentMode;
    system?: string;
    signal?: AbortSignal;
    cwd: string;
    onEvent: (e: AgentEvent) => void;
  }): Promise<AgentRunResult> {
    const signal = opts.signal ?? new AbortController().signal;
    const mode = opts.mode ?? 'solo';
    logger.info('orchestrator.runTurn', { mode, promptLen: opts.prompt.length });

    const { resolved, mentioned } = await this.context.resolveMentions(opts.prompt, opts.cwd);
    if (mentioned.length > 0) {
      opts.onEvent({ type: 'note', text: `Attached ${mentioned.length} mentioned file(s)` });
    }

    const primaryProvider = this.getProviderFor(this.config.primary.provider);
    const ctx: StrategyContext = {
      providers: this.config.providers,
      primaryProvider,
      primaryModel: this.config.primary.model,
      registry: this.config.registry,
      context: this.context,
      tools: this.tools,
      policy: this.config.policy,
    };
    if (this.config.secondary) {
      ctx.secondaryProvider = this.getProviderFor(this.config.secondary.provider);
      ctx.secondaryModel = this.config.secondary.model;
    }
    if (this.config.judge) {
      ctx.judgeProvider = this.getProviderFor(this.config.judge.provider);
      ctx.judgeModel = this.config.judge.model;
    }

    const strategy = getStrategy(mode, ctx);
    const runOpts: AgentRunOptions = {
      prompt: resolved,
      system: opts.system,
      mode,
      primary: this.config.primary,
      secondary: this.config.secondary,
      judge: this.config.judge,
      cwd: opts.cwd,
      signal: signal,
      onEvent: opts.onEvent,
    };

    const result = await strategy.run(runOpts, ctx);
    this.history = [...this.history, ...initialMessages(opts.prompt, opts.system), {
      role: 'assistant',
      content: [{ type: 'text', text: result.finalText }],
    }];
    return result;
  }

  /**
   * Run multiple turns in a loop (interactive chat).
   */
  async *runInteractive(opts: {
    initialSystem?: string;
    signal: AbortSignal;
    cwd: string;
    mode: AgentMode;
  }): AsyncGenerator<{ prompt: string; result: AgentRunResult }> {
    if (opts.initialSystem) {
      this.history = [
        { role: 'system', content: [{ type: 'text', text: opts.initialSystem }] },
        ...this.history,
      ];
    }
    while (!opts.signal.aborted) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const prompt: { text: string } | null = yield* (this.promptQueue() as any);
      if (!prompt) break;
      const result = await this.runTurn({
        prompt: prompt.text,
        mode: opts.mode,
        signal: opts.signal,
        cwd: opts.cwd,
        onEvent: () => {},
      });
      yield { prompt: prompt.text, result };
    }
  }

  private async *promptQueue(): AsyncGenerator<undefined, { text: string } | null> {
    yield undefined;
    return null;
  }
}
