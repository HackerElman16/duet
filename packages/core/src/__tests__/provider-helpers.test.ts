/**
 * Tests for the registry helpers.
 */

import { describe, it, expect } from 'vitest';
import {
  checkProviderHealth,
  listAllModels,
  findCheapestModel,
  findFastestModel,
  recommendModel,
  modelSummary,
  findModelInfo,
} from '../providers/registry.js';
import { AnthropicProvider } from '../providers/anthropic.js';
import { GeminiProvider } from '../providers/gemini.js';

describe('provider helpers', () => {
  const providers = [
    new AnthropicProvider({ apiKey: 'x' }),
    new GeminiProvider({ apiKey: 'x' }),
  ];

  it('checkProviderHealth without key', () => {
    const a = checkProviderHealth(providers[0]!, undefined);
    expect(a.available).toBe(false);
    expect(a.reason).toBe('No API key configured');
  });

  it('checkProviderHealth with key', () => {
    const a = checkProviderHealth(providers[0]!, 'sk-x');
    expect(a.available).toBe(true);
  });

  it('listAllModels', () => {
    const m = listAllModels(providers);
    expect(m.length).toBeGreaterThan(0);
  });

  it('findCheapestModel', () => {
    const m = findCheapestModel(providers, 'tools');
    expect(m).toBeDefined();
    expect(m!.supportsTools).toBe(true);
  });

  it('findFastestModel', () => {
    const m = findFastestModel(providers);
    expect(m).toBeDefined();
  });

  it('recommendModel by task', () => {
    expect(recommendModel(providers, 'code')?.id).toContain('sonnet');
    expect(recommendModel(providers, 'cheap')).toBeDefined();
    expect(recommendModel(providers, 'reasoning')?.supportsThinking).toBe(true);
  });

  it('modelSummary', () => {
    const m = providers[0]!.listModels()[0]!;
    const s = modelSummary(m);
    expect(s).toContain(m.id);
    expect(s).toContain('ctx');
  });

  it('findModelInfo', () => {
    const m = findModelInfo('claude-sonnet-4-6', providers);
    expect(m?.id).toBe('claude-sonnet-4-6');
    expect(findModelInfo('nonexistent', providers)).toBeUndefined();
  });
});
