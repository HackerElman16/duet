/**
 * Tests for the planner.
 */

import { describe, it, expect } from 'vitest';
import type { Provider, ProviderMessage, StreamEvent } from '../types.js';
import { Planner } from '../agent/planner.js';

function makeProvider(reply: string): Provider {
  return {
    id: 'anthropic',
    displayName: 'fake',
    listModels: () => [],
    estimateCost: () => 0,
    countTokens: async () => 0,
    async *stream(_opts: { model: string; messages: ProviderMessage[]; tools: never[]; signal: AbortSignal }): AsyncIterable<StreamEvent> {
      yield { type: 'text_delta', text: reply };
      yield { type: 'message_end', stopReason: 'end_turn' };
    },
  };
}

describe('Planner', () => {
  it('parses a JSON plan', async () => {
    const reply = JSON.stringify({
      goal: 'Add login',
      rationale: 'Add a login form and handler.',
      steps: [
        { title: 'Create form', detail: 'HTML form', files: ['login.html'], risk: 'low', tools: ['write_file'] },
        { title: 'Add handler', detail: 'POST handler', files: ['login.ts'], risk: 'medium', tools: ['edit_file'] },
      ],
    });
    const p = new Planner(makeProvider(reply), 'fake');
    const plan = await p.makePlan('Add a login page', new AbortController().signal);
    expect(plan.goal).toBe('Add login');
    expect(plan.steps.length).toBe(2);
    expect(plan.steps[0]!.title).toBe('Create form');
  });

  it('rejects non-JSON reply', async () => {
    const p = new Planner(makeProvider('not json'), 'fake');
    await expect(p.makePlan('x', new AbortController().signal)).rejects.toThrow();
  });

  it('toMarkdown renders the plan', async () => {
    const reply = JSON.stringify({
      goal: 'G',
      rationale: 'R',
      steps: [{ title: 'S1', detail: 'D1', files: [], risk: 'low', tools: [] }],
    });
    const plan = await new Planner(makeProvider(reply), 'fake').makePlan('x', new AbortController().signal);
    const md = Planner.toMarkdown(plan);
    expect(md).toContain('# G');
    expect(md).toContain('## S1');
  });
});
