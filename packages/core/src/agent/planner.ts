/**
 * Plan-mode. Asks the model to produce a structured plan (steps, files to
 * touch, risks) without making any file changes. The user reviews, edits,
 * and approves before execution.
 */

import { z } from 'zod';
import type { Provider, ProviderMessage } from '../types.js';

export interface PlanStep {
  id: string;
  title: string;
  detail: string;
  prompt: string;
  files: string[];
  risk: 'low' | 'medium' | 'high';
  tools: string[];
  done?: boolean;
}

export interface Plan {
  id: string;
  goal: string;
  rationale: string;
  steps: PlanStep[];
  estimatedCostUsd?: number;
  createdAt: number;
  approvedAt?: number;
}

const PLAN_SCHEMA = z.object({
  goal: z.string(),
  rationale: z.string(),
  steps: z
    .array(
      z.object({
        title: z.string(),
        detail: z.string(),
        files: z.array(z.string()),
        risk: z.enum(['low', 'medium', 'high']),
        tools: z.array(z.string()),
      }),
    )
    .min(1),
});

export class Planner {
  constructor(private provider: Provider, private model: string) {}

  async makePlan(prompt: string, signal: AbortSignal, system?: string): Promise<Plan> {
    const planSystem = `${system ?? ''}\n\nYou are a planning assistant. Given a user request, produce a structured plan as JSON only. Do not implement anything. The JSON schema is:
{
  "goal": "one-line restatement of the goal",
  "rationale": "1-2 sentence approach",
  "steps": [
    { "title": "...", "detail": "...", "files": ["path/to/file"], "risk": "low|medium|high", "tools": ["read_file", "edit_file"] }
  ]
}
Respond with valid JSON only.`.trim();

    const messages: ProviderMessage[] = [
      { role: 'user', content: [{ type: 'text', text: prompt }] },
    ];

    let text = '';
    for await (const ev of this.provider.stream({
      model: this.model,
      system: planSystem,
      messages,
      tools: [],
      signal,
    })) {
      if (ev.type === 'text_delta') text += ev.text;
    }

    // Extract JSON from the response
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Model did not return a parseable plan');
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonMatch[0]);
    } catch (e) {
      throw new Error(`Plan JSON parse failed: ${(e as Error).message}`);
    }
    const validated = PLAN_SCHEMA.parse(parsed);
    return {
      id: `plan_${Date.now()}`,
      goal: validated.goal,
      rationale: validated.rationale,
      steps: validated.steps.map((s, i) => ({
        id: `s${i + 1}`,
        title: s.title,
        detail: s.detail,
        prompt: s.detail,
        files: s.files,
        risk: s.risk,
        tools: s.tools,
      })),
      createdAt: Date.now(),
    };
  }

  static toMarkdown(plan: Plan): string {
    const lines: string[] = [];
    lines.push(`# ${plan.goal}`);
    lines.push('');
    lines.push(plan.rationale);
    lines.push('');
    for (const s of plan.steps) {
      lines.push(`## ${s.title} _(${s.risk})_`);
      lines.push(s.detail);
      if (s.files.length) lines.push(`\nFiles: ${s.files.map((f) => `\`${f}\``).join(', ')}`);
      if (s.tools.length) lines.push(`\nTools: ${s.tools.map((t) => `\`${t}\``).join(', ')}`);
      lines.push('');
    }
    return lines.join('\n');
  }
}
