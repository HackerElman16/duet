/**
 * Anthropic provider. Wraps @anthropic-ai/sdk to conform to the unified
 * Provider interface: streaming text/thinking/tool-call deltas, token
 * counting, cost estimation. Defensive parsing — never trust provider output.
 */

import Anthropic from '@anthropic-ai/sdk';
import type {
  ContentBlock,
  ModelInfo,
  Provider,
  ProviderId,
  ProviderMessage,
  StreamEvent,
  StreamOptions,
  ToolSpec,
  Usage,
} from '../types.js';
import {
  ProviderAuthError,
  ProviderBadResponseError,
  ProviderNetworkError,
  ProviderRateLimitError,
} from '../errors/index.js';
import { logger } from '../logger/index.js';

const ANTHROPIC_MODELS: ModelInfo[] = [
  {
    id: 'claude-opus-4-8',
    provider: 'anthropic',
    displayName: 'Claude Opus 4.8',
    contextWindow: 200_000,
    maxOutput: 32_000,
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    costPerMillionInput: 15,
    costPerMillionOutput: 75,
    costPerMillionCacheRead: 1.5,
    costPerMillionCacheWrite: 18.75,
  },
  {
    id: 'claude-sonnet-4-6',
    provider: 'anthropic',
    displayName: 'Claude Sonnet 4.6',
    contextWindow: 200_000,
    maxOutput: 16_000,
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    costPerMillionInput: 3,
    costPerMillionOutput: 15,
    costPerMillionCacheRead: 0.3,
    costPerMillionCacheWrite: 3.75,
  },
  {
    id: 'claude-haiku-4-5-20251001',
    provider: 'anthropic',
    displayName: 'Claude Haiku 4.5',
    contextWindow: 200_000,
    maxOutput: 8_000,
    supportsTools: true,
    supportsVision: true,
    supportsThinking: false,
    costPerMillionInput: 0.8,
    costPerMillionOutput: 4,
    costPerMillionCacheRead: 0.08,
    costPerMillionCacheWrite: 1,
  },
];

function toAnthropicMessages(messages: ProviderMessage[]): {
  system?: string;
  messages: Anthropic.MessageParam[];
} {
  let system: string | undefined;
  const out: Anthropic.MessageParam[] = [];

  for (const m of messages) {
    if (m.role === 'system') {
      const text = m.content
        .filter((b): b is Extract<ContentBlock, { type: 'text' }> => b.type === 'text')
        .map((b) => b.text)
        .join('\n');
      system = system ? `${system}\n\n${text}` : text;
      continue;
    }
    if (m.role === 'tool') {
      // Group consecutive tool results into one user message (Anthropic requires user role)
      const toolResults = m.content
        .filter((b): b is Extract<ContentBlock, { type: 'tool_result' }> => b.type === 'tool_result')
        .map((b) => ({
          type: 'tool_result' as const,
          tool_use_id: b.callId,
          content: typeof b.result === 'string' ? b.result : JSON.stringify(b.result),
          is_error: b.isError,
        }));
      if (toolResults.length > 0) {
        out.push({ role: 'user', content: toolResults });
      }
      continue;
    }
    if (m.role === 'user') {
      const blocks: Anthropic.ContentBlockParam[] = [];
      for (const b of m.content) {
        if (b.type === 'text') {
          blocks.push({ type: 'text', text: b.text });
        } else if (b.type === 'tool_result') {
          blocks.push({
            type: 'tool_result',
            tool_use_id: b.callId,
            content: typeof b.result === 'string' ? b.result : JSON.stringify(b.result),
            is_error: b.isError,
          });
        }
      }
      if (blocks.length > 0) {
        out.push({ role: 'user', content: blocks });
      }
      continue;
    }
    if (m.role === 'assistant') {
      const blocks: Anthropic.ContentBlockParam[] = [];
      for (const b of m.content) {
        if (b.type === 'text') {
          blocks.push({ type: 'text', text: b.text });
        } else if (b.type === 'thinking') {
          blocks.push({ type: 'thinking', thinking: b.text, signature: '' });
        } else if (b.type === 'tool_call') {
          blocks.push({
            type: 'tool_use',
            id: b.id,
            name: b.name,
            input: (b.args ?? {}) as Anthropic.ToolUseBlockParam['input'],
          });
        }
      }
      if (blocks.length > 0) {
        out.push({ role: 'assistant', content: blocks });
      }
    }
  }
  return system !== undefined ? { system, messages: out } : { messages: out };
}

function toAnthropicTools(tools: ToolSpec[]): Anthropic.Tool[] {
  return tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.inputSchema as Anthropic.Tool.InputSchema,
  }));
}

function mapError(e: unknown): Error {
  if (e instanceof Anthropic.AuthenticationError) {
    return new ProviderAuthError('anthropic', e);
  }
  if (e instanceof Anthropic.RateLimitError) {
    const retryAfter =
      typeof (e as { headers?: { get?: (k: string) => string | null } }).headers?.get ===
        'function'
        ? Number(
            (
              e as unknown as { headers: { get: (k: string) => string | null } }
            ).headers.get('retry-after'),
          ) || undefined
        : undefined;
    return new ProviderRateLimitError('anthropic', retryAfter, e);
  }
  if (e instanceof Anthropic.APIConnectionError) {
    return new ProviderNetworkError('anthropic', e);
  }
  if (e instanceof Anthropic.APIError) {
    return new ProviderBadResponseError('anthropic', `${e.status} ${e.name}`, e);
  }
  if (e instanceof Error) return e;
  return new Error(String(e));
}

export interface AnthropicProviderOptions {
  apiKey: string;
  baseUrl?: string;
}

export class AnthropicProvider implements Provider {
  readonly id: ProviderId = 'anthropic';
  readonly displayName = 'Anthropic';
  private client: Anthropic;

  constructor(opts: AnthropicProviderOptions) {
    this.client = new Anthropic({
      apiKey: opts.apiKey,
      baseURL: opts.baseUrl,
    });
  }

  listModels(): ModelInfo[] {
    return ANTHROPIC_MODELS.slice();
  }

  estimateCost(usage: Usage, model: string): number {
    const info = ANTHROPIC_MODELS.find((m) => m.id === model);
    if (!info) return 0;
    const input = usage.inputTokens / 1_000_000;
    const output = usage.outputTokens / 1_000_000;
    const cacheRead = (usage.cacheReadTokens ?? 0) / 1_000_000;
    const cacheWrite = (usage.cacheWriteTokens ?? 0) / 1_000_000;
    return (
      input * info.costPerMillionInput +
      output * info.costPerMillionOutput +
      cacheRead * (info.costPerMillionCacheRead ?? 0) +
      cacheWrite * (info.costPerMillionCacheWrite ?? 0)
    );
  }

  async countTokens(messages: ProviderMessage[], model: string): Promise<number> {
    const { system, messages: anthropicMessages } = toAnthropicMessages(messages);
    try {
      const res = await this.client.messages.countTokens({
        model,
        messages: anthropicMessages,
        ...(system ? { system } : {}),
      });
      return res.input_tokens;
    } catch (e) {
      logger.warn('anthropic.countTokens failed; falling back to estimate', { error: String(e) });
      // Fallback: ~4 chars per token
      const charCount = JSON.stringify(anthropicMessages).length + (system?.length ?? 0);
      return Math.ceil(charCount / 4);
    }
  }

  async *stream(opts: StreamOptions): AsyncIterable<StreamEvent> {
    const { system, messages } = toAnthropicMessages(opts.messages);
    const tools = toAnthropicTools(opts.tools ?? []);

    let stream: Awaited<ReturnType<typeof this.client.messages.stream>>;
    try {
      stream = this.client.messages.stream({
        model: opts.model,
        messages,
        ...(system ? { system } : {}),
        ...(tools.length > 0 ? { tools } : {}),
        max_tokens: opts.maxTokens ?? 16_000,
        ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
        ...(opts.topP !== undefined ? { top_p: opts.topP } : {}),
        ...(opts.thinking?.enabled
          ? {
              thinking: {
                type: 'enabled' as const,
                budget_tokens: opts.thinking.budgetTokens ?? 10_000,
              },
            }
          : {}),
      });
    } catch (e) {
      throw mapError(e);
    }

    const pendingToolCalls = new Map<
      string,
      { name: string; inputJson: string }
    >();
    let finalStopReason = 'end_turn';
    let finalUsage: Usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

    yield { type: 'message_start', model: opts.model };

    try {
      for await (const event of stream) {
        if (opts.signal?.aborted) {
          stream.controller.abort();
          throw new Error('aborted');
        }
        switch (event.type) {
          case 'message_start': {
            const m = event.message;
            finalUsage = {
              inputTokens: m.usage.input_tokens,
              outputTokens: m.usage.output_tokens,
              totalTokens: m.usage.input_tokens + m.usage.output_tokens,
              cacheReadTokens: (m.usage as { cache_read_input_tokens?: number })
                .cache_read_input_tokens,
              cacheWriteTokens: (m.usage as { cache_creation_input_tokens?: number })
                .cache_creation_input_tokens,
            };
            break;
          }
          case 'content_block_start': {
            if (event.content_block.type === 'tool_use') {
              pendingToolCalls.set(event.content_block.id, {
                name: event.content_block.name,
                inputJson: '',
              });
              yield {
                type: 'tool_call_start',
                id: event.content_block.id,
                name: event.content_block.name,
              };
            } else if (event.content_block.type === 'thinking') {
              // thinking block started; deltas follow
            }
            break;
          }
          case 'content_block_delta': {
            const delta = event.delta;
            if (delta.type === 'text_delta') {
              yield { type: 'text_delta', text: delta.text };
            } else if (delta.type === 'thinking_delta') {
              yield { type: 'thinking_delta', text: delta.thinking };
            } else if (delta.type === 'input_json_delta') {
              const tc = pendingToolCalls.get(event.index.toString());
              // Note: Anthropic uses index, not id, for deltas. We need to map
              // index -> id. We do this by tracking insertion order.
              const id = [...pendingToolCalls.entries()].find(
                ([, v]) => v.inputJson === '',
              )?.[0];
              if (id) {
                const entry = pendingToolCalls.get(id);
                if (entry) {
                  entry.inputJson += delta.partial_json;
                  yield {
                    type: 'tool_call_delta',
                    id,
                    argsDelta: delta.partial_json,
                  };
                }
              }
            }
            break;
          }
          case 'content_block_stop': {
            // Find the last pending tool call and finalize it
            const lastId = [...pendingToolCalls.entries()].find(
              ([, v]) => v.inputJson !== '' && !v.inputJson.endsWith('"finalized"'),
            )?.[0];
            if (lastId) {
              const tc = pendingToolCalls.get(lastId);
              if (tc) {
                tc.inputJson += '';
                let parsed: unknown = {};
                try {
                  parsed = tc.inputJson ? JSON.parse(tc.inputJson) : {};
                } catch (e) {
                  logger.warn('Failed to parse tool args', { id: lastId, error: String(e) });
                  parsed = { _raw: tc.inputJson };
                }
                yield { type: 'tool_call_end', id: lastId, args: parsed };
              }
            }
            break;
          }
          case 'message_delta': {
            if (event.delta.stop_reason) {
              finalStopReason = event.delta.stop_reason;
            }
            finalUsage = {
              ...finalUsage,
              outputTokens: event.usage.output_tokens,
              totalTokens: finalUsage.inputTokens + event.usage.output_tokens,
            };
            break;
          }
          case 'message_stop': {
            yield { type: 'usage', ...finalUsage };
            yield { type: 'message_end', stopReason: finalStopReason };
            break;
          }
        }
      }
    } catch (e) {
      if (opts.signal?.aborted) {
        throw new Error('aborted');
      }
      throw mapError(e);
    }
  }
}
