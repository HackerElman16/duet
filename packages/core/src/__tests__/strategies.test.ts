/**
 * Tests for all 6 orchestrator strategies with fake providers.
 */

import { describe, it, expect } from 'vitest';
import type { Provider, ProviderMessage, StreamEvent, Usage, AgentMode, ProviderId } from '../types.js';
import { getStrategy, type StrategyContext } from '../agent/strategies/index.js';
import { createDefaultRegistry } from '../tools/index.js';
import { ContextManager } from '../agent/context.js';
import type { PermissionPolicy, AgentEvent } from '../types.js';

function makeFakeProvider(id: ProviderId, replies: string[]): Provider {
  return {
    id,
    displayName: id,
    listModels: () => [],
    estimateCost: () => 0,
    countTokens: async () => 0,
    async *stream(_opts: { model: string; messages: ProviderMessage[]; tools: never[]; signal: AbortSignal }): AsyncIterable<StreamEvent> {
      for (const r of replies) {
        yield { type: 'text_delta', text: r };
      }
      yield { type: 'message_end', stopReason: 'end_turn' };
    },
  };
}

const policy: PermissionPolicy = {
  default: 'allow',
  rules: [],
  trustedFolders: [],
  readOnly: false,
  sandbox: 'off',
};

function makeCtx(mode: AgentMode, secondary?: { provider: Provider; model: string }): StrategyContext {
  const primary = makeFakeProvider('anthropic', ['primary says hi']);
  const ctx: StrategyContext = {
    providers: [primary, ...(secondary ? [secondary.provider] : [])],
    primaryProvider: primary,
    primaryModel: 'p',
    registry: createDefaultRegistry(),
    context: new ContextManager({ model: 'p', providers: [], reserveForOutput: 100, warningThreshold: 0.5 }),
    tools: [],
    policy,
  };
  if (secondary) {
    ctx.secondaryProvider = secondary.provider;
    ctx.secondaryModel = secondary.model;
  }
  return ctx;
}

describe('strategies', () => {
  it('solo produces a result', async () => {
    const ctx = makeCtx('solo');
    const events: AgentEvent[] = [];
    const r = await getStrategy('solo', ctx).run(
      {
        prompt: 'hello',
        mode: 'solo',
        cwd: process.cwd(),
        signal: new AbortController().signal,
        onEvent: (e) => events.push(e),
      },
      ctx,
    );
    expect(r.finalText).toContain('primary');
    expect(r.mode).toBe('solo');
  });

  it('duet runs primary then secondary', async () => {
    const secondary = { provider: makeFakeProvider('gemini', ['critique here']), model: 'g' };
    const ctx = makeCtx('duet', secondary);
    const r = await getStrategy('duet', ctx).run(
      {
        prompt: 'review',
        mode: 'duet',
        cwd: process.cwd(),
        signal: new AbortController().signal,
        onEvent: () => {},
      },
      ctx,
    );
    expect(r.mode).toBe('duet');
    expect(r.finalText).toBeDefined();
  });

  it('race runs both in parallel', async () => {
    const secondary = { provider: makeFakeProvider('gemini', ['B answer', ' more']), model: 'g' };
    const ctx = makeCtx('race', secondary);
    const r = await getStrategy('race', ctx).run(
      { prompt: 'race', mode: 'race', cwd: process.cwd(), signal: new AbortController().signal, onEvent: () => {} },
      ctx,
    );
    expect(r.mode).toBe('race');
  });

  it('relay uses both', async () => {
    const secondary = { provider: makeFakeProvider('gemini', ['indexed context']), model: 'g' };
    const ctx = makeCtx('relay', secondary);
    const r = await getStrategy('relay', ctx).run(
      { prompt: 'relay', mode: 'relay', cwd: process.cwd(), signal: new AbortController().signal, onEvent: () => {} },
      ctx,
    );
    expect(r.mode).toBe('relay');
  });

  it('council runs two + judge', async () => {
    const secondary = { provider: makeFakeProvider('gemini', ['B']), model: 'g' };
    const ctx = makeCtx('council', secondary);
    ctx.judgeProvider = ctx.primaryProvider;
    ctx.judgeModel = 'p';
    const r = await getStrategy('council', ctx).run(
      { prompt: 'council', mode: 'council', cwd: process.cwd(), signal: new AbortController().signal, onEvent: () => {} },
      ctx,
    );
    expect(r.mode).toBe('council');
  });

  it('debate runs rounds', async () => {
    const secondary = { provider: makeFakeProvider('gemini', ['B']), model: 'g' };
    const ctx = makeCtx('debate', secondary);
    const r = await getStrategy('debate', ctx).run(
      { prompt: 'debate', mode: 'debate', cwd: process.cwd(), signal: new AbortController().signal, onEvent: () => {} },
      ctx,
    );
    expect(r.mode).toBe('debate');
  });
});
