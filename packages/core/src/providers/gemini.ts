/**
 * Google Gemini provider. Wraps @google/genai to conform to the unified
 * Provider interface. Gemini uses functionCall/functionResponse parts.
 */

import { GoogleGenAI, type Content, type Part, type FunctionDeclaration } from '@google/genai';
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

const GEMINI_MODELS: ModelInfo[] = [
  {
    id: 'gemini-3.1-pro-preview',
    provider: 'gemini',
    displayName: 'Gemini 3.1 Pro Preview',
    contextWindow: 1_000_000,
    maxOutput: 8_000,
    supportsTools: true,
    supportsVision: true,
    supportsThinking: true,
    costPerMillionInput: 1.25,
    costPerMillionOutput: 10,
  },
  {
    id: 'gemini-3.5-flash',
    provider: 'gemini',
    displayName: 'Gemini 3.5 Flash',
    contextWindow: 1_000_000,
    maxOutput: 8_000,
    supportsTools: true,
    supportsVision: true,
    supportsThinking: false,
    costPerMillionInput: 0.075,
    costPerMillionOutput: 0.3,
  },
  {
    id: 'gemini-3.1-flash-lite',
    provider: 'gemini',
    displayName: 'Gemini 3.1 Flash Lite',
    contextWindow: 1_000_000,
    maxOutput: 8_000,
    supportsTools: true,
    supportsVision: true,
    supportsThinking: false,
    costPerMillionInput: 0.025,
    costPerMillionOutput: 0.1,
  },
];

function toGeminiContents(messages: ProviderMessage[]): {
  systemInstruction?: string;
  contents: Content[];
} {
  let systemInstruction: string | undefined;
  const contents: Content[] = [];

  for (const m of messages) {
    if (m.role === 'system') {
      const text = m.content
        .filter((b): b is Extract<ContentBlock, { type: 'text' }> => b.type === 'text')
        .map((b) => b.text)
        .join('\n');
      systemInstruction = systemInstruction ? `${systemInstruction}\n\n${text}` : text;
      continue;
    }

    if (m.role === 'tool') {
      // Each tool result is a functionResponse part from a 'user' role
      const parts: Part[] = m.content
        .filter((b): b is Extract<ContentBlock, { type: 'tool_result' }> => b.type === 'tool_result')
        .map((b) => {
          const name = b.callId; // We encoded name in callId for some flows; if not, fallback
          return {
            functionResponse: {
              name: name.includes(':') ? name.split(':').slice(1).join(':') : name,
              response:
                typeof b.result === 'string'
                  ? { output: b.result }
                  : (b.result as Record<string, unknown>),
            },
          };
        });
      if (parts.length > 0) {
        contents.push({ role: 'user', parts });
      }
      continue;
    }

    if (m.role === 'user') {
      const parts: Part[] = [];
      for (const b of m.content) {
        if (b.type === 'text') {
          parts.push({ text: b.text });
        } else if (b.type === 'tool_result') {
          parts.push({
            functionResponse: {
              name: b.callId,
              response:
                typeof b.result === 'string'
                  ? { output: b.result }
                  : (b.result as Record<string, unknown>),
            },
          });
        }
      }
      if (parts.length > 0) contents.push({ role: 'user', parts });
      continue;
    }

    if (m.role === 'assistant') {
      const parts: Part[] = [];
      for (const b of m.content) {
        if (b.type === 'text') {
          if (b.text) parts.push({ text: b.text });
        } else if (b.type === 'thinking') {
          // Gemini may not surface thoughts in the same way; we just store as text note
          if (b.text) parts.push({ text: `[thinking] ${b.text}` });
        } else if (b.type === 'tool_call') {
          const name = b.name.includes(':') ? b.name : b.name;
          parts.push({
            functionCall: {
              name,
              args: (b.args ?? {}) as Record<string, unknown>,
            },
          });
        }
      }
      if (parts.length > 0) contents.push({ role: 'model', parts });
    }
  }
  return systemInstruction !== undefined
    ? { systemInstruction, contents }
    : { contents };
}

function toGeminiTools(tools: ToolSpec[]): FunctionDeclaration[] {
  return tools.map((t) => ({
    name: t.name,
    description: t.description,
    parameters: t.inputSchema as FunctionDeclaration['parameters'],
  }));
}

function mapError(e: unknown): Error {
  if (!e) return new Error('unknown error');
  const msg = e instanceof Error ? e.message : String(e);
  const lower = msg.toLowerCase();
  if (lower.includes('api key') || lower.includes('unauthenticated') || lower.includes('401')) {
    return new ProviderAuthError('gemini', e);
  }
  if (lower.includes('rate') || lower.includes('quota') || lower.includes('429')) {
    return new ProviderRateLimitError('gemini', undefined, e);
  }
  if (
    lower.includes('econn') ||
    lower.includes('network') ||
    lower.includes('enotfound') ||
    lower.includes('fetch failed')
  ) {
    return new ProviderNetworkError('gemini', e);
  }
  if (e instanceof Error) {
    return new ProviderBadResponseError('gemini', msg, e);
  }
  return new ProviderBadResponseError('gemini', msg, e);
}

export interface GeminiProviderOptions {
  apiKey: string;
  baseUrl?: string;
}

export class GeminiProvider implements Provider {
  readonly id: ProviderId = 'gemini';
  readonly displayName = 'Google Gemini';
  private client: GoogleGenAI;

  constructor(opts: GeminiProviderOptions) {
    this.client = new GoogleGenAI({
      apiKey: opts.apiKey,
      ...(opts.baseUrl ? { httpOptions: { baseUrl: opts.baseUrl } } : {}),
    });
  }

  listModels(): ModelInfo[] {
    return GEMINI_MODELS.slice();
  }

  estimateCost(usage: Usage, model: string): number {
    const info = GEMINI_MODELS.find((m) => m.id === model);
    if (!info) return 0;
    const input = usage.inputTokens / 1_000_000;
    const output = usage.outputTokens / 1_000_000;
    return input * info.costPerMillionInput + output * info.costPerMillionOutput;
  }

  async countTokens(messages: ProviderMessage[], model: string): Promise<number> {
    const { systemInstruction, contents } = toGeminiContents(messages);
    try {
      const res = await this.client.models.countTokens({
        model,
        contents,
        ...(systemInstruction ? { config: { systemInstruction } } : {}),
      });
      return res.totalTokens ?? 0;
    } catch (e) {
      logger.warn('gemini.countTokens failed; using fallback estimate', { error: String(e) });
      const charCount = JSON.stringify(contents).length + (systemInstruction?.length ?? 0);
      return Math.ceil(charCount / 4);
    }
  }

  async *stream(opts: StreamOptions): AsyncIterable<StreamEvent> {
    const { systemInstruction, contents } = toGeminiContents(opts.messages);
    const tools = toGeminiTools(opts.tools ?? []);

    yield { type: 'message_start', model: opts.model };

    let response;
    try {
      const config: Record<string, unknown> = {};
      if (systemInstruction) config.systemInstruction = systemInstruction;
      if (tools.length > 0) {
        config.tools = [{ functionDeclarations: tools }];
      }
      if (opts.maxTokens) config.maxOutputTokens = opts.maxTokens;
      if (opts.temperature !== undefined) config.temperature = opts.temperature;
      if (opts.topP !== undefined) config.topP = opts.topP;
      if (opts.thinking?.enabled) {
        config.thinkingConfig = {
          thinkingBudget: opts.thinking.budgetTokens ?? 8_000,
          includeThoughts: true,
        };
      }

      response = await this.client.models.generateContentStream({
        model: opts.model,
        contents,
        config: Object.keys(config).length > 0 ? config : undefined,
      });
    } catch (e) {
      throw mapError(e);
    }

    let finalStopReason = 'end_turn';
    let finalUsage: Usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

    try {
      for await (const chunk of response) {
        if (opts.signal?.aborted) {
          throw new Error('aborted');
        }

        // Usage metadata
        const meta = chunk.usageMetadata;
        if (meta) {
          const inT = meta.promptTokenCount ?? finalUsage.inputTokens;
          const outT = meta.candidatesTokenCount ?? finalUsage.outputTokens;
          finalUsage = {
            inputTokens: inT,
            outputTokens: outT,
            totalTokens: inT + outT,
            cacheReadTokens: meta.cachedContentTokenCount,
          };
        }

        const candidate = chunk.candidates?.[0];
        if (candidate?.finishReason) {
          finalStopReason = String(candidate.finishReason).toLowerCase();
        }

        const parts = candidate?.content?.parts ?? [];
        for (const part of parts) {
          if (part.text !== undefined && part.text !== null) {
            // Heuristic: parts that come from thoughts are tagged
            if ((part as { thought?: boolean }).thought) {
              yield { type: 'thinking_delta', text: part.text };
            } else {
              yield { type: 'text_delta', text: part.text };
            }
          }
          if (part.functionCall) {
            const id = `fc_${Math.random().toString(36).slice(2, 10)}`;
            const name = part.functionCall.name ?? 'unknown';
            const args = (part.functionCall.args ?? {}) as Record<string, unknown>;
            yield { type: 'tool_call_start', id, name };
            yield { type: 'tool_call_end', id, args };
          }
        }
      }
    } catch (e) {
      if (opts.signal?.aborted) throw new Error('aborted');
      throw mapError(e);
    }

    yield { type: 'usage', ...finalUsage };
    yield { type: 'message_end', stopReason: finalStopReason };
  }
}
