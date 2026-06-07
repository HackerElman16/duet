/**
 * Agentic loop: drive the model → tool execution → result cycle until the
 * model emits no more tool calls or limits are reached.
 */

import type {
  AgentEvent,
  AgentStep,
  ContentBlock,
  Provider,
  ProviderMessage,
  StreamEvent,
  ToolResult,
  ToolSpec,
  Usage,
} from '../types.js';
import { ToolRegistry } from '../tools/types.js';
import { ContextManager, mergeUsage } from './context.js';
import { logger } from '../logger/index.js';
import { ToolExecutionError } from '../errors/index.js';
import { evaluatePermission } from '../tools/permissions.js';
import { asDuetError } from '../errors/index.js';

export interface LoopConfig {
  provider: Provider;
  model: string;
  registry: ToolRegistry;
  context: ContextManager;
  tools: ToolSpec[];
  policy: import('../types.js').PermissionPolicy;
  cwd: string;
  maxIterations: number;
  system?: string;
  signal: AbortSignal;
  onEvent: (e: AgentEvent) => void;
  onAsk?: (question: string) => Promise<boolean>;
  onActivity?: (text: string) => void;
}

export interface LoopResult {
  finalText: string;
  steps: AgentStep[];
  totalUsage: Usage;
  stopReason: string;
  iterations: number;
}

export async function runAgentLoop(
  messages: ProviderMessage[],
  config: LoopConfig,
): Promise<LoopResult> {
  const steps: AgentStep[] = [];
  let totalUsage: Usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
  let workingMessages = messages.slice();
  let finalText = '';
  let stopReason = 'end_turn';
  let iter = 0;

  for (iter = 0; iter < config.maxIterations; iter++) {
    if (config.signal.aborted) {
      stopReason = 'aborted';
      break;
    }
    config.context.setModel(config.model);

    const status = await config.context.computeStatus(workingMessages);
    if (status.shouldCompact) {
      config.onEvent({ type: 'note', text: `Context at ${(status.percentUsed * 100).toFixed(0)}%; consider /compact` });
    }

    config.onEvent({ type: 'step_start', index: iter, model: config.model });
    const stepStart = Date.now();
    let stepText = '';
    let stepThinking = '';
    let stepUsage: Usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
    const toolCalls: { id: string; name: string; args: unknown }[] = [];
    let stepStopReason = 'end_turn';

    try {
      for await (const ev of config.provider.stream({
        model: config.model,
        system: config.system,
        messages: workingMessages,
        tools: config.tools,
        signal: config.signal,
      })) {
        if (config.signal.aborted) break;
        handleStreamEvent(ev, config, (e) => {
          if (e.type === 'text') {
            stepText += e.text;
          } else if (e.type === 'thinking') {
            stepThinking += e.text;
          } else if (e.type === 'tool_call') {
            toolCalls.push({ id: e.id, name: e.name, args: e.args });
          } else if (e.type === 'usage') {
            const u = e.usage;
            stepUsage = {
              inputTokens: u.inputTokens,
              outputTokens: u.outputTokens,
              totalTokens: u.totalTokens,
              cacheReadTokens: u.cacheReadTokens,
              cacheWriteTokens: u.cacheWriteTokens,
            };
          } else if (e.type === 'done') {
            stepStopReason = e.stopReason;
          }
          config.onEvent(e);
        });
      }
    } catch (e) {
      const err = asDuetError(e);
      config.onEvent({ type: 'error', error: err });
      throw err;
    }

    finalText = stepText;
    totalUsage = mergeUsage(totalUsage, stepUsage);

    const step: AgentStep = {
      index: iter,
      role: 'assistant',
      model: config.model,
      text: stepText,
      thinking: stepThinking || undefined,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      usage: stepUsage,
      startedAt: stepStart,
      endedAt: Date.now(),
      stopReason: stepStopReason,
    };
    steps.push(step);

    // Append assistant message to working history
    const assistantBlocks: ContentBlock[] = [];
    if (stepThinking) assistantBlocks.push({ type: 'thinking', text: stepThinking });
    if (stepText) assistantBlocks.push({ type: 'text', text: stepText });
    for (const tc of toolCalls) {
      assistantBlocks.push({ type: 'tool_call', id: tc.id, name: tc.name, args: tc.args });
    }
    if (assistantBlocks.length > 0) {
      workingMessages = [...workingMessages, { role: 'assistant', content: assistantBlocks }];
    }

    if (toolCalls.length === 0) {
      stopReason = stepStopReason;
      break;
    }

    // Execute tool calls. Independent read-only calls (read_file, list_dir, glob, grep,
    // todo_read, fetch_url) run in parallel; everything else is sequential to keep
    // the human-in-the-loop story sane.
    const toolResults: ToolResult[] = [];
    const resultBlocks: ContentBlock[] = [];

    const PARALLEL_TOOLS = new Set(['read_file', 'list_dir', 'glob', 'grep', 'todo_read', 'fetch_url']);
    const parallel = toolCalls.filter((tc) => PARALLEL_TOOLS.has(tc.name) && !evaluatePermission(config.policy, { tool: tc.name, args: tc.args, cwd: config.cwd, destructive: false }).toString().includes('deny'));
    const sequential = toolCalls.filter((tc) => !parallel.includes(tc));

    const executeOne = async (tc: typeof toolCalls[number]): Promise<{ tr: ToolResult; block: ContentBlock }> => {
      if (config.signal.aborted) {
        const tr: ToolResult = { callId: tc.id, result: { error: 'aborted' }, isError: true, durationMs: 0 };
        return { tr, block: { type: 'tool_result', callId: tc.id, result: tr.result, isError: true } };
      }
      const decision = evaluatePermission(config.policy, {
        tool: tc.name,
        args: tc.args,
        cwd: config.cwd,
        destructive: true,
      });
      if (decision === 'deny') {
        const res: ToolResult = {
          callId: tc.id,
          result: { error: 'Permission denied by policy' },
          isError: true,
          durationMs: 0,
        };
        return { tr: res, block: { type: 'tool_result', callId: tc.id, result: res.result, isError: true } };
      }
      try {
        config.onEvent({ type: 'tool_call', id: tc.id, name: tc.name, args: tc.args, model: config.model });
        const ctx = {
          cwd: config.cwd,
          signal: config.signal,
          policy: config.policy,
          ask: config.onAsk ?? (async () => true),
          onActivity: config.onActivity,
        };
        const result = await config.registry.execute(tc.name, tc.args, ctx);
        const tr: ToolResult = { ...result, callId: tc.id };
        return { tr, block: { type: 'tool_result', callId: tc.id, result: tr.result, isError: tr.isError } };
      } catch (e) {
        const err = asDuetError(e);
        const tr: ToolResult = {
          callId: tc.id,
          result: { error: err.userMessage, code: err.code },
          isError: true,
          durationMs: 0,
        };
        logger.warn('Tool execution failed', { tool: tc.name, error: err.message });
        return { tr, block: { type: 'tool_result', callId: tc.id, result: tr.result, isError: true } };
      }
    };

    if (parallel.length > 0) {
      const results = await Promise.all(parallel.map(executeOne));
      for (const r of results) {
        toolResults.push(r.tr);
        resultBlocks.push(r.block);
        config.onEvent({ type: 'tool_result', result: r.tr, model: config.model });
      }
    }
    for (const tc of sequential) {
      const r = await executeOne(tc);
      toolResults.push(r.tr);
      resultBlocks.push(r.block);
      config.onEvent({ type: 'tool_result', result: r.tr, model: config.model });
    }

    if (resultBlocks.length > 0) {
      workingMessages = [...workingMessages, { role: 'user', content: resultBlocks }];
    }

    if (config.signal.aborted) {
      stopReason = 'aborted';
      break;
    }
  }

  if (iter >= config.maxIterations) {
    stopReason = 'max_iterations';
  }

  return { finalText, steps, totalUsage, stopReason, iterations: iter };
}

function handleStreamEvent(
  ev: StreamEvent,
  _config: LoopConfig,
  onInternal: (e: AgentEvent) => void,
): void {
  switch (ev.type) {
    case 'text_delta':
      onInternal({ type: 'text', text: ev.text });
      break;
    case 'thinking_delta':
      onInternal({ type: 'thinking', text: ev.text });
      break;
    case 'tool_call_start':
    case 'tool_call_delta':
      // start events used by provider internals; we surface a single tool_call event on end
      break;
    case 'tool_call_end':
      onInternal({ type: 'tool_call', id: ev.id, name: '', args: ev.args });
      break;
    case 'usage':
      onInternal({
        type: 'usage',
        usage: {
          inputTokens: ev.inputTokens,
          outputTokens: ev.outputTokens,
          totalTokens: ev.inputTokens + ev.outputTokens,
          cacheReadTokens: ev.cacheRead,
          cacheWriteTokens: ev.cacheWrite,
        },
      });
      break;
    case 'message_start':
    case 'message_end':
      onInternal({ type: 'note', text: ev.type === 'message_end' ? `stream ended: ${ev.stopReason}` : 'stream started' });
      break;
    case 'error':
      throw new ToolExecutionError('stream', ev.error.message);
  }
}
