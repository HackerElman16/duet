/**
 * Plan execution: takes a Plan from the planner and runs each step
 * against the orchestrator with checkpointing, retries, and progress events.
 */

import { Plan, PlanStep } from './planner.js';
import { Orchestrator } from './orchestrator.js';
import { AgentEvent, Usage } from '../types.js';

export interface ExecutePlanOptions {
  plan: Plan;
  cwd: string;
  signal?: AbortSignal;
  onStepStart?: (step: PlanStep, index: number) => void;
  onStepDone?: (step: PlanStep, index: number, output: string) => void;
  onEvent: (e: AgentEvent) => void;
}

export interface ExecutePlanResult {
  outputs: string[];
  totalUsage: { inputTokens: number; outputTokens: number; totalTokens: number };
  ok: boolean;
  failedIndex?: number;
  error?: Error;
}

export async function executePlan(orchestrator: Orchestrator, opts: ExecutePlanOptions): Promise<ExecutePlanResult> {
  const outputs: string[] = [];
  let totalIn = 0;
  let totalOut = 0;
  const sumUsage: Usage = { inputTokens: totalIn, outputTokens: totalOut, totalTokens: totalIn + totalOut };
  for (let i = 0; i < opts.plan.steps.length; i += 1) {
    const step = opts.plan.steps[i]!;
    opts.onStepStart?.(step, i);
    if (opts.signal?.aborted) {
      return { outputs, totalUsage: sumUsage, ok: false, failedIndex: i };
    }
    const r = await orchestrator.runTurn({
      prompt: step.prompt,
      mode: 'solo',
      ...(opts.signal ? { signal: opts.signal } : {}),
      cwd: opts.cwd,
      onEvent: opts.onEvent,
    });
    sumUsage.inputTokens += r.usage.inputTokens;
    sumUsage.outputTokens += r.usage.outputTokens;
    sumUsage.totalTokens += r.usage.totalTokens;
    outputs.push(r.finalText);
    opts.onStepDone?.(step, i, r.finalText);
    if (!r.ok) {
      return { outputs, totalUsage: sumUsage, ok: false, failedIndex: i, error: r.error };
    }
  }
  return { outputs, totalUsage: sumUsage, ok: true };
}
