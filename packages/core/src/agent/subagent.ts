/**
 * Sub-agent: spawns focused agents with restricted tool sets, isolated
 * contexts, and bounded iterations. Used for "delegate this to a sub-task"
 * within strategies.
 */

import { AgentEvent, ProviderMessage, ToolSpec, Provider, Usage } from '../types.js';
import { ToolRegistry } from '../tools/types.js';

export interface SubAgentTask {
  goal: string;
  tools: ToolSpec[];
  maxIterations: number;
  cwd: string;
  system?: string;
}

export interface SubAgentResult {
  ok: boolean;
  text: string;
  iterations: number;
  toolCalls: number;
  usage: Usage;
  events: Array<AgentEvent | import('../types.js').StreamEvent>;
}

export interface SubAgentOptions {
  provider: Provider;
  registry: ToolRegistry;
  signal?: AbortSignal;
  onEvent?: (e: import('../types.js').AgentEvent | import('../types.js').StreamEvent) => void;
}

export class SubAgent {
  private provider: Provider;
  private registry: ToolRegistry;
  private opts: SubAgentOptions;

  constructor(opts: SubAgentOptions) {
    this.provider = opts.provider;
    this.registry = opts.registry;
    this.opts = opts;
  }

  async run(task: SubAgentTask): Promise<SubAgentResult> {
    const events: Array<AgentEvent | import('../types.js').StreamEvent> = [];
    const toolCalls: ToolSpec[] = task.tools;
    const messages: ProviderMessage[] = [
      ...(task.system ? [{ role: 'system' as const, content: [{ type: 'text' as const, text: task.system }] }] : []),
      { role: 'user' as const, content: [{ type: 'text' as const, text: task.goal }] },
    ];
    let totalUsage: Usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
    let iterations = 0;
    let toolCallCount = 0;
    let finalText = '';

    while (iterations < task.maxIterations) {
      iterations += 1;
      const stream = this.provider.stream({
        model: this.opts.provider.listModels()[0]?.id ?? 'unknown',
        messages,
        ...(toolCalls.length ? { tools: toolCalls } : {}),
        ...(this.opts.signal ? { signal: this.opts.signal } : {}),
      });

      let acc = '';
      const toolUses: { id: string; name: string; args: Record<string, unknown> }[] = [];
      for await (const ev of stream) {
        events.push(ev);
        this.opts.onEvent?.(ev);
        if (ev.type === 'text_delta') acc += ev.text;
        if (ev.type === 'tool_call_start') {
          toolUses.push({ id: ev.id, name: ev.name, args: {} });
        }
        if (ev.type === 'tool_call_end') {
          const existing = toolUses.find((t) => t.id === ev.id);
          if (existing) existing.args = (ev.args ?? {}) as Record<string, unknown>;
        }
        if (ev.type === 'usage') {
          const evTotal = ev.inputTokens + ev.outputTokens;
          totalUsage = {
            inputTokens: totalUsage.inputTokens + ev.inputTokens,
            outputTokens: totalUsage.outputTokens + ev.outputTokens,
            totalTokens: totalUsage.totalTokens + evTotal,
          };
        }
      }

      messages.push({ role: 'assistant', content: [{ type: 'text', text: acc }, ...toolUses.map((t) => ({ type: 'tool_use' as const, id: t.id, name: t.name, input: t.args }))] });
      finalText = acc;

      if (toolUses.length === 0) break;

      for (const use of toolUses) {
        toolCallCount += 1;
        const tool = this.registry.get(use.name);
        if (!tool) {
          messages.push({ role: 'user', content: [{ type: 'tool_result', callId: use.id, result: `Tool not found: ${use.name}`, isError: true }] });
          continue;
        }
        try {
          const ctrl = new AbortController();
          const result = await tool.execute(use.args, { signal: ctrl.signal, cwd: task.cwd, policy: { default: 'allow', rules: [], trustedFolders: [], readOnly: false, sandbox: 'off' }, ask: async () => true });
          messages.push({ role: 'user', content: [{ type: 'tool_result', callId: use.id, result: typeof result === 'string' ? result : JSON.stringify(result) }] });
        } catch (e) {
          messages.push({ role: 'user', content: [{ type: 'tool_result', callId: use.id, result: (e as Error).message, isError: true }] });
        }
      }
    }

    return {
      ok: iterations < task.maxIterations,
      text: finalText,
      iterations,
      toolCalls: toolCallCount,
      usage: totalUsage,
      events,
    };
  }
}
