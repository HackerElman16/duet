/**
 * Tests for workflow runner.
 */

import { describe, it, expect } from 'vitest';
import { WorkflowRunner, interpolate, yamlLooseParse, WorkflowSchema } from '../workflow/index.js';
import type { WorkflowContext } from '../workflow/index.js';

describe('workflow', () => {
  it('interpolates vars', () => {
    const ctx: WorkflowContext = { vars: { name: 'world' }, results: new Map(), cwd: '/' };
    expect(interpolate('hello ${name}', ctx)).toBe('hello world');
  });

  it('yamlLooseParse basic', () => {
    const y = `name: test\ndescription: a workflow\nsteps:\n  - name: a\n    prompt: do a\n  - name: b\n    prompt: do b\n`;
    const parsed = yamlLooseParse(y);
    expect((parsed as { name: string }).name).toBe('test');
  });

  it('WorkflowSchema validates', () => {
    const w = WorkflowSchema.parse({
      name: 't',
      description: '',
      steps: [{ name: 's1', prompt: 'p', checkpoint: false, parallel: false, timeoutMs: 1000 }],
    });
    expect(w.steps[0]!.name).toBe('s1');
  });

  it('WorkflowRunner executes steps', async () => {
    const calls: string[] = [];
    const runner = new WorkflowRunner(
      {
        name: 't',
        description: '',
        vars: {},
        onError: 'stop',
        steps: [
          { name: 'a', prompt: 'a', checkpoint: false, parallel: false, timeoutMs: 5000 },
          { name: 'b', prompt: 'b', checkpoint: false, parallel: false, timeoutMs: 5000 },
        ],
      },
      {
        runPrompt: async (p) => {
          calls.push(p);
          return { text: `done: ${p}` };
        },
        createCheckpoint: async () => undefined,
      },
    );
    const ctx: WorkflowContext = { vars: {}, results: new Map(), cwd: '/' };
    const r = await runner.run(ctx, new AbortController().signal);
    expect(r).toHaveLength(2);
    expect(calls).toEqual(['a', 'b']);
    expect(ctx.results.get('a')).toBeDefined();
  });

  it('WorkflowRunner handles error', async () => {
    const runner = new WorkflowRunner(
      {
        name: 't',
        description: '',
        vars: {},
        onError: 'stop',
        steps: [
          { name: 'a', prompt: 'a', checkpoint: false, parallel: false, timeoutMs: 1000 },
          { name: 'b', prompt: 'b', checkpoint: false, parallel: false, timeoutMs: 1000 },
        ],
      },
      {
        runPrompt: async () => {
          throw new Error('boom');
        },
        createCheckpoint: async () => undefined,
      },
    );
    const ctx: WorkflowContext = { vars: {}, results: new Map(), cwd: '/' };
    const r = await runner.run(ctx, new AbortController().signal);
    expect(r[0]!.ok).toBe(false);
  });
});
