/**
 * Strategy interface. Each orchestrator mode implements a strategy. The
 * orchestrator dispatches to whichever strategy matches the mode.
 */

import type {
  AgentEvent,
  AgentMode,
  AgentRunOptions,
  AgentRunResult,
  Provider,
  ProviderMessage,
  ToolSpec,
} from '../../types.js';
import type { ToolRegistry } from '../../tools/types.js';
import type { ContextManager } from '../context.js';
import type { PermissionPolicy } from '../../types.js';
import { SoloStrategy } from './solo.js';
import { DuetStrategy } from './duet.js';
import { RaceStrategy } from './race.js';
import { RelayStrategy } from './relay.js';
import { CouncilStrategy } from './council.js';
import { DebateStrategy } from './debate.js';

export interface StrategyContext {
  providers: Provider[];
  primaryProvider: Provider;
  primaryModel: string;
  secondaryProvider?: Provider;
  secondaryModel?: string;
  judgeProvider?: Provider;
  judgeModel?: string;
  registry: ToolRegistry;
  context: ContextManager;
  tools: ToolSpec[];
  policy: PermissionPolicy;
}

export interface Strategy {
  readonly mode: AgentMode;
  run(opts: AgentRunOptions, ctx: StrategyContext): Promise<AgentRunResult>;
  buildSystemPrompt(base: string): string;
}

const STRATEGIES: Record<AgentMode, new (ctx: StrategyContext) => Strategy> = {
  solo: SoloStrategy,
  duet: DuetStrategy,
  race: RaceStrategy,
  relay: RelayStrategy,
  council: CouncilStrategy,
  debate: DebateStrategy,
};

export function getStrategy(mode: AgentMode, ctx: StrategyContext): Strategy {
  const Ctor = STRATEGIES[mode];
  if (!Ctor) throw new Error(`Unknown mode: ${mode}`);
  return new Ctor(ctx);
}

export function initialMessages(prompt: string, system?: string): ProviderMessage[] {
  const out: ProviderMessage[] = [];
  if (system) {
    out.push({ role: 'system', content: [{ type: 'text', text: system }] });
  }
  out.push({ role: 'user', content: [{ type: 'text', text: prompt }] });
  return out;
}

export function emit(event: AgentEvent, onEvent: (e: AgentEvent) => void): void {
  onEvent(event);
}

export { SoloStrategy, DuetStrategy, RaceStrategy, RelayStrategy, CouncilStrategy, DebateStrategy };
