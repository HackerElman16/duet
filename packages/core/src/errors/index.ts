/**
 * Error hierarchy for Duet. All thrown errors should extend DuetError so the
 * CLI can render friendly messages instead of raw stack traces.
 */

export type ErrorCode =
  | 'CONFIG_INVALID'
  | 'CONFIG_MISSING_KEY'
  | 'PROVIDER_AUTH'
  | 'PROVIDER_RATE_LIMIT'
  | 'PROVIDER_NETWORK'
  | 'PROVIDER_BAD_RESPONSE'
  | 'TOOL_NOT_FOUND'
  | 'TOOL_INVALID_ARGS'
  | 'TOOL_PERMISSION_DENIED'
  | 'TOOL_EXECUTION_FAILED'
  | 'TOOL_TIMEOUT'
  | 'PATCH_FAILED'
  | 'SESSION_NOT_FOUND'
  | 'SESSION_CORRUPT'
  | 'CHECKPOINT_FAILED'
  | 'MCP_CONNECTION'
  | 'MCP_TOOL_FAILED'
  | 'ORCHESTRATOR_INVALID_MODE'
  | 'BUDGET_EXCEEDED'
  | 'ABORTED'
  | 'UNKNOWN';

export interface DuetErrorContext {
  provider?: string;
  model?: string;
  toolName?: string;
  filePath?: string;
  statusCode?: number;
  retryAfter?: number;
  cause?: unknown;
  [key: string]: unknown;
}

export class DuetError extends Error {
  readonly code: ErrorCode;
  readonly context: DuetErrorContext;
  readonly userMessage: string;
  readonly retryable: boolean;
  readonly docsUrl?: string;

  constructor(opts: {
    code: ErrorCode;
    message: string;
    userMessage?: string;
    context?: DuetErrorContext;
    retryable?: boolean;
    docsUrl?: string;
    cause?: unknown;
  }) {
    super(opts.message);
    this.name = 'DuetError';
    this.code = opts.code;
    this.context = opts.context ?? {};
    this.userMessage = opts.userMessage ?? opts.message;
    this.retryable = opts.retryable ?? false;
    if (opts.docsUrl) this.docsUrl = opts.docsUrl;
    if (opts.cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = opts.cause;
    }
  }

  toJSON(): Record<string, unknown> {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      userMessage: this.userMessage,
      retryable: this.retryable,
      context: this.context,
      stack: this.stack,
    };
  }
}

export class ConfigError extends DuetError {
  constructor(message: string, context: DuetErrorContext = {}) {
    super({
      code: 'CONFIG_INVALID',
      message,
      userMessage: `Configuration error: ${message}`,
      context,
    });
    this.name = 'ConfigError';
  }
}

export class MissingApiKeyError extends DuetError {
  constructor(provider: string) {
    super({
      code: 'CONFIG_MISSING_KEY',
      message: `Missing API key for provider ${provider}`,
      userMessage: `No API key found for ${provider}. Run \`duet init\` or set ${
        provider === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'GEMINI_API_KEY'
      }.`,
      context: { provider },
    });
    this.name = 'MissingApiKeyError';
  }
}

export class ProviderAuthError extends DuetError {
  constructor(provider: string, cause?: unknown) {
    super({
      code: 'PROVIDER_AUTH',
      message: `Authentication failed for ${provider}`,
      userMessage: `Authentication failed for ${provider}. Check your API key.`,
      context: { provider, cause },
      retryable: false,
    });
    this.name = 'ProviderAuthError';
  }
}

export class ProviderRateLimitError extends DuetError {
  constructor(provider: string, retryAfter?: number, cause?: unknown) {
    super({
      code: 'PROVIDER_RATE_LIMIT',
      message: `Rate limit hit for ${provider}`,
      userMessage: `Rate limited by ${provider}. ${
        retryAfter ? `Retry in ${retryAfter}s.` : 'Please wait and try again.'
      }`,
      context: { provider, retryAfter, cause },
      retryable: true,
    });
    this.name = 'ProviderRateLimitError';
  }
}

export class ProviderNetworkError extends DuetError {
  constructor(provider: string, cause?: unknown) {
    super({
      code: 'PROVIDER_NETWORK',
      message: `Network error talking to ${provider}`,
      userMessage: `Could not reach ${provider}. Check your network connection.`,
      context: { provider, cause },
      retryable: true,
    });
    this.name = 'ProviderNetworkError';
  }
}

export class ProviderBadResponseError extends DuetError {
  constructor(provider: string, detail: string, cause?: unknown) {
    super({
      code: 'PROVIDER_BAD_RESPONSE',
      message: `Bad response from ${provider}: ${detail}`,
      userMessage: `${provider} returned an unexpected response.`,
      context: { provider, cause },
      retryable: false,
    });
    this.name = 'ProviderBadResponseError';
  }
}

export class ToolNotFoundError extends DuetError {
  constructor(toolName: string) {
    super({
      code: 'TOOL_NOT_FOUND',
      message: `Tool not found: ${toolName}`,
      userMessage: `Unknown tool: ${toolName}`,
      context: { toolName },
    });
    this.name = 'ToolNotFoundError';
  }
}

export class ToolInvalidArgsError extends DuetError {
  constructor(toolName: string, detail: string) {
    super({
      code: 'TOOL_INVALID_ARGS',
      message: `Invalid args for ${toolName}: ${detail}`,
      userMessage: `Tool ${toolName} received invalid arguments: ${detail}`,
      context: { toolName },
    });
    this.name = 'ToolInvalidArgsError';
  }
}

export class ToolPermissionDeniedError extends DuetError {
  constructor(toolName: string, reason: string) {
    super({
      code: 'TOOL_PERMISSION_DENIED',
      message: `Permission denied for ${toolName}: ${reason}`,
      userMessage: `Permission denied for ${toolName}: ${reason}`,
      context: { toolName },
    });
    this.name = 'ToolPermissionDeniedError';
  }
}

export class ToolExecutionError extends DuetError {
  constructor(toolName: string, detail: string, cause?: unknown) {
    super({
      code: 'TOOL_EXECUTION_FAILED',
      message: `${toolName} failed: ${detail}`,
      userMessage: `Tool ${toolName} failed: ${detail}`,
      context: { toolName, cause },
    });
    this.name = 'ToolExecutionError';
  }
}

export class ToolTimeoutError extends DuetError {
  constructor(toolName: string, timeoutMs: number) {
    super({
      code: 'TOOL_TIMEOUT',
      message: `${toolName} timed out after ${timeoutMs}ms`,
      userMessage: `Tool ${toolName} took too long (${Math.round(timeoutMs / 1000)}s)`,
      context: { toolName },
    });
    this.name = 'ToolTimeoutError';
  }
}

export class PatchError extends DuetError {
  constructor(detail: string, filePath?: string) {
    super({
      code: 'PATCH_FAILED',
      message: `Patch failed: ${detail}`,
      userMessage: `Could not apply patch: ${detail}`,
      context: { filePath },
    });
    this.name = 'PatchError';
  }
}

export class AbortedError extends DuetError {
  constructor(reason: string = 'user-cancelled') {
    super({
      code: 'ABORTED',
      message: `Aborted: ${reason}`,
      userMessage: 'Operation cancelled.',
      context: { reason },
    });
    this.name = 'AbortedError';
  }
}

export class BudgetExceededError extends DuetError {
  constructor(kind: 'tokens' | 'cost', limit: number, used: number) {
    super({
      code: 'BUDGET_EXCEEDED',
      message: `Budget exceeded: ${used} ${kind} > ${limit}`,
      userMessage: `Budget exceeded (${kind}). Used ${used}, limit ${limit}.`,
      context: { kind, limit, used },
    });
    this.name = 'BudgetExceededError';
  }
}

export function isDuetError(e: unknown): e is DuetError {
  return e instanceof DuetError;
}

export function asDuetError(e: unknown): DuetError {
  if (isDuetError(e)) return e;
  if (e instanceof Error) {
    return new DuetError({
      code: 'UNKNOWN',
      message: e.message,
      userMessage: e.message,
      cause: e,
      context: {},
    });
  }
  return new DuetError({
    code: 'UNKNOWN',
    message: String(e),
    userMessage: String(e),
    context: {},
  });
}
