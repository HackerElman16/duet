/**
 * Central type definitions used across core.
 */

export type ProviderId = 'anthropic' | 'gemini';

export type Role = 'system' | 'user' | 'assistant' | 'tool';

export type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'thinking'; text: string }
  | { type: 'tool_call'; id: string; name: string; args: unknown }
  | { type: 'tool_result'; callId: string; result: unknown; isError?: boolean }
  | { type: 'tool_use'; id: string; name: string; input: unknown };

export interface ProviderMessage {
  role: Role;
  content: ContentBlock[];
}

export type StreamEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'thinking_delta'; text: string }
  | { type: 'tool_call_start'; id: string; name: string }
  | { type: 'tool_call_delta'; id: string; argsDelta: string }
  | { type: 'tool_call_end'; id: string; args: unknown }
  | { type: 'usage'; inputTokens: number; outputTokens: number; cacheRead?: number; cacheWrite?: number }
  | { type: 'message_start'; model: string }
  | { type: 'message_end'; stopReason: string }
  | { type: 'error'; error: Error };

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
}

export interface ModelInfo {
  id: string;
  provider: ProviderId;
  displayName: string;
  contextWindow: number;
  maxOutput: number;
  supportsTools: boolean;
  supportsVision: boolean;
  supportsThinking: boolean;
  costPerMillionInput: number;
  costPerMillionOutput: number;
  costPerMillionCacheRead?: number;
  costPerMillionCacheWrite?: number;
}

export interface Provider {
  readonly id: ProviderId;
  readonly displayName: string;
  listModels(): ModelInfo[];
  stream(opts: StreamOptions): AsyncIterable<StreamEvent>;
  countTokens(messages: ProviderMessage[], model: string): Promise<number>;
  estimateCost(usage: Usage, model: string): number;
}

export interface StreamOptions {
  model: string;
  system?: string;
  messages: ProviderMessage[];
  tools?: ToolSpec[];
  signal?: AbortSignal;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  thinking?: { enabled: boolean; budgetTokens?: number };
}

export interface ToolSpec {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface ToolResult {
  callId: string;
  result: unknown;
  isError?: boolean;
  durationMs: number;
}

export interface AgentStep {
  index: number;
  role: 'assistant' | 'tool';
  model?: string;
  text: string;
  thinking?: string;
  toolCalls?: { id: string; name: string; args: unknown }[];
  toolResults?: ToolResult[];
  usage?: Usage;
  startedAt: number;
  endedAt: number;
  stopReason?: string;
}

export type AgentMode = 'solo' | 'duet' | 'race' | 'relay' | 'council' | 'debate';

export interface AgentRunOptions {
  prompt: string;
  system?: string;
  mode: AgentMode;
  primary?: { provider: ProviderId; model: string };
  secondary?: { provider: ProviderId; model: string };
  judge?: { provider: ProviderId; model: string };
  cwd: string;
  signal: AbortSignal;
  budget?: { maxTokens?: number; maxCostUsd?: number };
  onEvent: (event: AgentEvent) => void;
}

export type AgentEvent = (
  | { type: 'step_start'; index: number }
  | { type: 'text'; text: string }
  | { type: 'thinking'; text: string }
  | { type: 'tool_call'; id: string; name: string; args: unknown }
  | { type: 'tool_result'; result: ToolResult }
  | { type: 'usage'; usage: Usage }
  | { type: 'mode_change'; mode: AgentMode; detail?: string }
  | { type: 'note'; text: string }
  | { type: 'done'; stopReason: string; steps: AgentStep[] }
  | { type: 'error'; error: Error }
) & { model?: string };

export interface AgentRunResult {
  finalText: string;
  steps: AgentStep[];
  usage: Usage;
  costUsd: number;
  mode: AgentMode;
  startedAt: number;
  endedAt: number;
  ok: boolean;
  error?: Error;
}

export interface PermissionPolicy {
  default: 'allow' | 'ask' | 'deny';
  rules: PermissionRule[];
  trustedFolders: string[];
  readOnly: boolean;
  sandbox: 'off' | 'strict' | 'loose';
}

export type PermissionRule =
  | { action: 'allow'; tools: string[]; paths?: string[] }
  | { action: 'deny'; tools: string[]; paths?: string[] }
  | { action: 'ask'; tools: string[]; paths?: string[] };

export interface SessionMetadata {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  mode: AgentMode;
  primary?: { provider: ProviderId; model: string };
  secondary?: { provider: ProviderId; model: string };
  cwd: string;
  parentId?: string;
  branchPoint?: number;
  tags: string[];
}

export interface CheckpointEntry {
  id: string;
  createdAt: number;
  description: string;
  files: Record<string, string>;
  messageIndex: number;
}

export interface BudgetStatus {
  usedTokens: number;
  usedCostUsd: number;
  limitTokens?: number;
  limitCostUsd?: number;
  remainingTokens?: number;
  remainingCostUsd?: number;
  percentUsed: number;
  warning: 'ok' | 'approaching' | 'exceeded';
}
