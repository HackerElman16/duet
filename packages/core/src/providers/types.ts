/**
 * Provider interface and shared types.
 */

import { ProviderMessage, Usage, StreamEvent } from '../types.js';

export type { ProviderMessage, Usage, StreamEvent };

export interface StreamOptions {
  model: string;
  system?: string;
  messages: ProviderMessage[];
  tools: unknown[];
  signal?: AbortSignal;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  thinking?: { enabled: boolean; budgetTokens?: number };
}

export interface ToolUseEvent {
  id: string;
  name: string;
  args: unknown;
}

export interface ProviderConfig {
  apiKey: string;
  baseUrl?: string;
  defaultHeaders?: Record<string, string>;
}

export interface ProviderHealth {
  ok: boolean;
  latencyMs?: number;
  error?: string;
}
