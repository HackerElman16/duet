/**
 * Provider abstraction. Both Anthropic and Gemini implement this interface
 * to normalize streaming, tool-calling, thinking, token counts, and cost.
 */

import type {
  ModelInfo,
  Provider,
  ProviderId,
  ProviderMessage,
  StreamEvent,
  StreamOptions,
  ToolSpec,
  Usage,
} from '../types.js';
import { AnthropicProvider } from './anthropic.js';
import { GeminiProvider } from './gemini.js';

export const DEFAULT_MODELS: Record<ProviderId, string> = {
  anthropic: 'claude-sonnet-4-6',
  gemini: 'gemini-3.5-flash',
};

export const PROVIDER_DEFAULTS: Record<
  ProviderId,
  { apiKeyEnv: string; baseUrlEnv: string; displayName: string }
> = {
  anthropic: {
    apiKeyEnv: 'ANTHROPIC_API_KEY',
    baseUrlEnv: 'ANTHROPIC_BASE_URL',
    displayName: 'Anthropic',
  },
  gemini: {
    apiKeyEnv: 'GEMINI_API_KEY',
    baseUrlEnv: 'GEMINI_BASE_URL',
    displayName: 'Google Gemini',
  },
};

export function createProvider(
  id: ProviderId,
  opts: { apiKey: string; baseUrl?: string },
): Provider {
  if (id === 'anthropic') {
    return new AnthropicProvider({ apiKey: opts.apiKey, baseUrl: opts.baseUrl });
  }
  if (id === 'gemini') {
    return new GeminiProvider({ apiKey: opts.apiKey, baseUrl: opts.baseUrl });
  }
  throw new Error(`Unknown provider: ${id as string}`);
}

export function providerForModel(modelId: string, providers: Provider[]): Provider {
  for (const p of providers) {
    for (const m of p.listModels()) {
      if (m.id === modelId) return p;
    }
  }
  throw new Error(`No provider registered for model ${modelId}`);
}

export function findModelInfo(
  modelId: string,
  providers: readonly Provider[],
): ModelInfo | undefined {
  for (const p of providers) {
    for (const m of p.listModels()) {
      if (m.id === modelId) return m;
    }
  }
  return undefined;
}

export function messagesToString(messages: readonly ProviderMessage[]): string {
  return messages
    .map((m) => {
      const text = m.content
        .filter((b) => b.type === 'text')
        .map((b) => (b.type === 'text' ? b.text : ''))
        .join('');
      return `[${m.role}] ${text}`;
    })
    .join('\n');
}

export function toolsToNames(tools: readonly ToolSpec[]): string {
  return tools.map((t) => t.name).join(',');
}

export { checkProviderHealth, listAllModels, findCheapestModel, findFastestModel, modelSummary, recommendModel, type ProviderStatus } from './helpers.js';

export { AnthropicProvider, GeminiProvider };
