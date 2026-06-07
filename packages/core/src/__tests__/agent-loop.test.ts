/**
 * Tests for the agent loop with a fake provider.
 */

import { describe, it, expect } from 'vitest';
import type { Provider, ProviderMessage, StreamEvent, Usage } from '../types.js';
import { runAgentLoop } from '../agent/loop.js';
import { createDefaultRegistry } from '../tools/index.js';
import { ContextManager } from '../agent/context.js';
import type { PermissionPolicy } from '../types.js';

class FakeProvider implements Provider {
  id = 'anthropic' as const;
  displayName = 'fake';
  private events: StreamEvent[];
  constructor(events: StreamEvent[]) {
    this.events = events;
  }
  listModels() {
    return [];
  }
  estimateCost(_u: Usage, _m: string) {
    return 0;
  }
  async countTokens(_m: ProviderMessage[], _model: string) {
    return 100;
  }
  async *stream(_opts: { model: string; messages: ProviderMessage[]; tools: never[]; signal: AbortSignal }): AsyncIterable<StreamEvent> {
    for (const e of this.events) yield e;
  }
}

const policy: PermissionPolicy = {
  default: 'allow',
  rules: [],
  trustedFolders: [],
  readOnly: false,
  sandbox: 'off',
};

describe('runAgentLoop', () => {
  it('completes with no tool calls', async () => {
    const provider = new FakeProvider([
      { type: 'text_delta', text: 'hi' },
      { type: 'usage', inputTokens: 5, outputTokens: 3 },
      { type: 'message_end', stopReason: 'end_turn' },
    ]);
    const events: unknown[] = [];
    const r = await runAgentLoop(
      [{ role: 'user', content: [{ type: 'text', text: 'hello' }] }],
      {
        provider,
        model: 'fake',
        registry: createDefaultRegistry(),
        context: new ContextManager({ model: 'fake', providers: [], reserveForOutput: 100, warningThreshold: 0.5 }),
        tools: [],
        policy,
        cwd: process.cwd(),
        maxIterations: 5,
        signal: new AbortController().signal,
        onEvent: (e) => events.push(e),
      },
    );
    expect(r.finalText).toBe('hi');
    expect(r.stopReason).toBe('end_turn');
  });

  it('executes a tool call', async () => {
    const provider = new FakeProvider([
      { type: 'tool_call_start', id: 't1', name: 'list_dir' },
      { type: 'tool_call_end', id: 't1', args: { path: '.' } },
      { type: 'text_delta', text: 'done' },
      { type: 'message_end', stopReason: 'end_turn' },
    ]);
    const r = await runAgentLoop(
      [{ role: 'user', content: [{ type: 'text', text: 'go' }] }],
      {
        provider,
        model: 'fake',
        registry: createDefaultRegistry(),
        context: new ContextManager({ model: 'fake', providers: [], reserveForOutput: 100, warningThreshold: 0.5 }),
        tools: createDefaultRegistry().specs(),
        policy,
        cwd: process.cwd(),
        maxIterations: 5,
        signal: new AbortController().signal,
        onEvent: () => {},
      },
    );
    expect(r.finalText).toBe('done');
    expect(r.steps.length).toBeGreaterThanOrEqual(1);
  });

  it('respects maxIterations', async () => {
    const provider = new FakeProvider([
      { type: 'tool_call_start', id: 't1', name: 'list_dir' },
      { type: 'tool_call_end', id: 't1', args: { path: '.' } },
    ]);
    const r = await runAgentLoop(
      [{ role: 'user', content: [{ type: 'text', text: 'go' }] }],
      {
        provider,
        model: 'fake',
        registry: createDefaultRegistry(),
        context: new ContextManager({ model: 'fake', providers: [], reserveForOutput: 100, warningThreshold: 0.5 }),
        tools: createDefaultRegistry().specs(),
        policy,
        cwd: process.cwd(),
        maxIterations: 2,
        signal: new AbortController().signal,
        onEvent: () => {},
      },
    );
    expect(['tool_use', 'max_iterations']).toContain(r.stopReason);
  });
});
