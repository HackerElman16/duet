/**
 * Tests for the error hierarchy.
 */

import { describe, it, expect } from 'vitest';
import {
  DuetError,
  isDuetError,
  asDuetError,
  ConfigError,
  MissingApiKeyError,
  ProviderAuthError,
  ProviderRateLimitError,
  ProviderNetworkError,
  ProviderBadResponseError,
  ToolNotFoundError,
  ToolInvalidArgsError,
  ToolPermissionDeniedError,
  ToolExecutionError,
  ToolTimeoutError,
  PatchError,
  AbortedError,
  BudgetExceededError,
} from '../errors/index.js';

describe('errors', () => {
  it('DuetError carries code and context', () => {
    const e = new DuetError({ code: 'TOOL_NOT_FOUND', message: 'x', context: { foo: 1 } });
    expect(e.code).toBe('TOOL_NOT_FOUND');
    expect(e.context.foo).toBe(1);
    expect(e.userMessage).toBe('x');
    expect(isDuetError(e)).toBe(true);
  });

  it('asDuetError wraps plain errors', () => {
    const e = new Error('plain');
    const w = asDuetError(e);
    expect(isDuetError(w)).toBe(true);
    expect(w.userMessage).toBe('plain');
  });

  it('asDuetError handles non-errors', () => {
    const w = asDuetError('string error');
    expect(w.userMessage).toBe('string error');
  });

  it('MissingApiKeyError for anthropic', () => {
    const e = new MissingApiKeyError('anthropic');
    expect(e.code).toBe('CONFIG_MISSING_KEY');
    expect(e.userMessage).toContain('ANTHROPIC_API_KEY');
  });

  it('MissingApiKeyError for gemini', () => {
    const e = new MissingApiKeyError('gemini');
    expect(e.userMessage).toContain('GEMINI_API_KEY');
  });

  it('ProviderRateLimitError retryable', () => {
    const e = new ProviderRateLimitError('anthropic', 30);
    expect(e.retryable).toBe(true);
    expect(e.context.retryAfter).toBe(30);
  });

  it('ProviderAuthError not retryable', () => {
    const e = new ProviderAuthError('gemini');
    expect(e.retryable).toBe(false);
  });

  it('ToolNotFoundError', () => {
    const e = new ToolNotFoundError('foo');
    expect(e.context.toolName).toBe('foo');
  });

  it('ToolInvalidArgsError', () => {
    const e = new ToolInvalidArgsError('foo', 'bad');
    expect(e.message).toContain('bad');
  });

  it('ToolPermissionDeniedError', () => {
    const e = new ToolPermissionDeniedError('foo', 'nope');
    expect(e.code).toBe('TOOL_PERMISSION_DENIED');
  });

  it('ToolExecutionError', () => {
    const e = new ToolExecutionError('foo', 'failed');
    expect(e.message).toContain('failed');
  });

  it('ToolTimeoutError', () => {
    const e = new ToolTimeoutError('foo', 5000);
    expect(e.context.toolName).toBe('foo');
  });

  it('PatchError', () => {
    const e = new PatchError('bad patch', 'foo.txt');
    expect(e.context.filePath).toBe('foo.txt');
  });

  it('AbortedError', () => {
    const e = new AbortedError('user');
    expect(e.code).toBe('ABORTED');
  });

  it('BudgetExceededError', () => {
    const e = new BudgetExceededError('cost', 10, 12);
    expect(e.message).toContain('12');
  });

  it('ConfigError', () => {
    const e = new ConfigError('bad');
    expect(e.code).toBe('CONFIG_INVALID');
  });

  it('ProviderNetworkError retryable', () => {
    const e = new ProviderNetworkError('anthropic');
    expect(e.retryable).toBe(true);
  });

  it('ProviderBadResponseError', () => {
    const e = new ProviderBadResponseError('gemini', 'oops');
    expect(e.context.provider).toBe('gemini');
  });
});
