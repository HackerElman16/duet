/**
 * Provider registry helpers. Looks up models, finds provider for a model,
 * validates configs.
 */

import type { ModelInfo, Provider, ProviderId } from '../types.js';
import { findModelInfo } from '../providers/registry.js';

export interface ProviderStatus {
  id: ProviderId;
  available: boolean;
  reason?: string;
  models: ModelInfo[];
}

export function checkProviderHealth(p: Provider, apiKey: string | undefined): ProviderStatus {
  if (!apiKey) {
    return { id: p.id, available: false, reason: 'No API key configured', models: p.listModels() };
  }
  return { id: p.id, available: true, models: p.listModels() };
}

export function listAllModels(providers: readonly Provider[]): ModelInfo[] {
  return providers.flatMap((p) => p.listModels());
}

export function findCheapestModel(providers: readonly Provider[], capability?: 'tools' | 'vision' | 'thinking'): ModelInfo | undefined {
  const all = listAllModels(providers);
  const filtered = capability ? all.filter((m) => {
    if (capability === 'tools') return m.supportsTools;
    if (capability === 'vision') return m.supportsVision;
    if (capability === 'thinking') return m.supportsThinking;
    return true;
  }) : all;
  if (filtered.length === 0) return undefined;
  return filtered.reduce((a, b) => (a.costPerMillionInput <= b.costPerMillionInput ? a : b));
}

export function findFastestModel(providers: readonly Provider[]): ModelInfo | undefined {
  const all = listAllModels(providers);
  if (all.length === 0) return undefined;
  return all.reduce((a, b) => (a.maxOutput >= b.maxOutput ? a : b));
}

export function modelSummary(model: ModelInfo): string {
  return `${model.provider}/${model.id} (ctx ${model.contextWindow.toLocaleString()}, out ${model.maxOutput.toLocaleString()}, in $${model.costPerMillionInput}/M, out $${model.costPerMillionOutput}/M)`;
}

export function recommendModel(providers: readonly Provider[], task: 'code' | 'long' | 'cheap' | 'reasoning'): ModelInfo | undefined {
  const all = listAllModels(providers);
  if (all.length === 0) return undefined;
  if (task === 'code') {
    return all.find((m) => m.id.includes('sonnet')) ?? all.find((m) => m.id.includes('pro'));
  }
  if (task === 'long') {
    return all.reduce((a, b) => (a.contextWindow >= b.contextWindow ? a : b));
  }
  if (task === 'cheap') {
    return all.reduce((a, b) => (a.costPerMillionInput + a.costPerMillionOutput <= b.costPerMillionInput + b.costPerMillionOutput ? a : b));
  }
  if (task === 'reasoning') {
    return all.find((m) => m.supportsThinking) ?? all[0];
  }
  return all[0];
}

export { findModelInfo };
