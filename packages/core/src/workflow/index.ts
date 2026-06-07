/**
 * Workflow: chains multiple prompts together, optionally with planning,
 * checkpoints, and post-conditions. Workflows are YAML/JSON-described.
 */

import { z } from 'zod';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';

export const WorkflowStepSchema = z.object({
  name: z.string(),
  prompt: z.string(),
  mode: z.enum(['solo', 'duet', 'race', 'relay', 'council', 'debate']).optional(),
  checkpoint: z.boolean().default(false),
  condition: z.string().optional(),
  retry: z
    .object({
      maxAttempts: z.number().int().min(1).max(10),
      backoffMs: z.number().int().min(0).max(60_000).default(1000),
      on: z.array(z.string()).default(['error', 'timeout']),
    })
    .optional(),
  parallel: z.boolean().default(false),
  timeoutMs: z.number().int().min(0).max(600_000).default(60_000),
});

export const WorkflowSchema = z.object({
  name: z.string(),
  description: z.string().default(''),
  vars: z.record(z.string()).default({}),
  steps: z.array(WorkflowStepSchema).min(1),
  onError: z.enum(['stop', 'continue', 'retry-all']).default('stop'),
});

export type WorkflowStep = z.infer<typeof WorkflowStepSchema>;
export type Workflow = z.infer<typeof WorkflowSchema>;

export type StepResult =
  | { ok: true; name: string; text: string; attempts: number; durationMs: number }
  | { ok: false; name: string; error: Error; attempts: number };

export interface WorkflowContext {
  vars: Record<string, string>;
  results: Map<string, StepResult>;
  cwd: string;
}

export function interpolate(template: string, ctx: WorkflowContext): string {
  return template.replace(/\$\{(\w+)\}/g, (_, key: string) => ctx.vars[key] ?? `\${${key}}`);
}

export async function loadWorkflow(filePath: string): Promise<Workflow> {
  const raw = await fs.readFile(filePath, 'utf-8');
  const data = filePath.endsWith('.json') ? JSON.parse(raw) : yamlLooseParse(raw);
  return WorkflowSchema.parse(data);
}

/**
 * Very small YAML subset parser (key:value, lists, nested indent).
 * Real YAML would require a dep; this is good enough for our workflows.
 */
export function yamlLooseParse(input: string): Record<string, unknown> {
  const lines = input.split(/\r?\n/);
  const root: Record<string, unknown> = {};
  const stack: { indent: number; obj: Record<string, unknown> }[] = [{ indent: -1, obj: root }];
  for (const raw of lines) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    const indent = raw.match(/^\s*/)?.[0].length ?? 0;
    while (stack.length > 1 && stack[stack.length - 1]!.indent >= indent) stack.pop();
    const top = stack[stack.length - 1]!.obj;
    const stripped = raw.trim();
    if (stripped.startsWith('- ')) {
      const value = parseScalar(stripped.slice(2));
      const lastKey = Object.keys(top).pop();
      if (lastKey) {
        const prev = top[lastKey];
        if (Array.isArray(prev)) prev.push(value);
        else top[lastKey] = [value];
      }
    } else {
      const m = stripped.match(/^([^:]+):\s*(.*)$/);
      if (!m) continue;
      const key = (m[1] ?? '').trim();
      const valueRaw = (m[2] ?? '').trim();
      if (valueRaw === '') {
        const child: Record<string, unknown> = {};
        top[key] = child;
        stack.push({ indent, obj: child });
      } else {
        top[key] = parseScalar(valueRaw);
      }
    }
  }
  return root;
}

function parseScalar(value: string): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === 'null' || value === '~') return null;
  if (/^-?\d+$/.test(value)) return parseInt(value, 10);
  if (/^-?\d+\.\d+$/.test(value)) return parseFloat(value);
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1);
  }
  return value;
}

export interface WorkflowRunnerDeps {
  runPrompt: (prompt: string, opts: { mode?: string; signal?: AbortSignal }) => Promise<{ text: string }>;
  createCheckpoint: (description: string) => Promise<void>;
}

export class WorkflowRunner {
  private deps: WorkflowRunnerDeps;
  private workflow: Workflow;
  constructor(workflow: Workflow, deps: WorkflowRunnerDeps) {
    this.workflow = workflow;
    this.deps = deps;
  }

  get name(): string {
    return this.workflow.name;
  }

  async run(ctx: WorkflowContext, signal: AbortSignal): Promise<StepResult[]> {
    const results: StepResult[] = [];
    const stepGroups = this.groupSteps();
    for (const group of stepGroups) {
      if (signal.aborted) break;
      if (group.length === 1) {
        const step = group[0]!;
        const r = await this.executeStep(step, ctx, signal);
        results.push(r);
        if (!r.ok && this.workflow.onError === 'stop') break;
      } else {
        const rs = await Promise.all(group.map((s) => this.executeStep(s, ctx, signal)));
        results.push(...rs);
        if (rs.some((r) => !r.ok) && this.workflow.onError === 'stop') break;
      }
    }
    return results;
  }

  private groupSteps(): WorkflowStep[][] {
    const groups: WorkflowStep[][] = [];
    let current: WorkflowStep[] = [];
    for (const s of this.workflow.steps) {
      if (s.parallel) current.push(s);
      else {
        if (current.length) groups.push(current);
        current = [s];
      }
    }
    if (current.length) groups.push(current);
    return groups;
  }

  private async executeStep(step: WorkflowStep, ctx: WorkflowContext, signal: AbortSignal): Promise<StepResult> {
    const max = step.retry?.maxAttempts ?? 1;
    const backoff = step.retry?.backoffMs ?? 1000;
    let lastErr: Error | undefined;
    for (let attempt = 1; attempt <= max; attempt += 1) {
      if (signal.aborted) {
        return { ok: false, name: step.name, error: new Error('Aborted'), attempts: attempt };
      }
      const start = Date.now();
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), step.timeoutMs);
        const out = await this.deps.runPrompt(interpolate(step.prompt, ctx), {
          ...(step.mode ? { mode: step.mode } : {}),
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (step.checkpoint) await this.deps.createCheckpoint(step.name);
        ctx.results.set(step.name, { ok: true, name: step.name, text: out.text, attempts: attempt, durationMs: Date.now() - start });
        return { ok: true, name: step.name, text: out.text, attempts: attempt, durationMs: Date.now() - start };
      } catch (e) {
        lastErr = e as Error;
        if (attempt < max) await new Promise((r) => setTimeout(r, backoff * attempt));
      }
    }
    ctx.results.set(step.name, { ok: false, name: step.name, error: lastErr ?? new Error('Unknown'), attempts: max });
    return { ok: false, name: step.name, error: lastErr ?? new Error('Unknown'), attempts: max };
  }
}

export async function listWorkflowsIn(cwd: string): Promise<string[]> {
  const dir = path.join(cwd, '.duet', 'workflows');
  try {
    const files = await fs.readdir(dir);
    return files.filter((f) => f.endsWith('.yml') || f.endsWith('.yaml') || f.endsWith('.json')).map((f) => path.join(dir, f));
  } catch {
    return [];
  }
}
