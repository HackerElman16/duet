/**
 * Embedding cache: stores vector embeddings keyed by content hash, so that
 * repeated semantic searches are fast.
 */

import * as crypto from 'node:crypto';
import { DiskLRUCache, cacheKey } from './index.js';

export interface EmbeddingRecord {
  text: string;
  vector: number[];
  model: string;
  createdAt: number;
}

export class EmbeddingStore {
  private cache: DiskLRUCache<EmbeddingRecord>;
  constructor(root: string, namespace = 'embeddings') {
    this.cache = new DiskLRUCache<EmbeddingRecord>({ root, namespace, ttlMs: 1000 * 60 * 60 * 24 * 30, maxEntries: 10_000, maxBytes: 200 * 1024 * 1024 });
  }

  async get(text: string, model: string): Promise<number[] | undefined> {
    const key = this.makeKey(text, model);
    const r = await this.cache.get(key);
    return r?.vector;
  }

  async set(text: string, vector: number[], model: string): Promise<void> {
    const key = this.makeKey(text, model);
    await this.cache.set(key, { text, vector, model, createdAt: Date.now() });
  }

  async batch(texts: string[], model: string, embed: (text: string) => Promise<number[]>): Promise<number[][]> {
    const out: number[][] = [];
    const misses: { idx: number; text: string }[] = [];
    for (let i = 0; i < texts.length; i += 1) {
      const v = await this.get(texts[i] ?? '', model);
      if (v) out[i] = v;
      else misses.push({ idx: i, text: texts[i] ?? '' });
    }
    for (const m of misses) {
      const v = await embed(m.text);
      await this.set(m.text, v, model);
      out[m.idx] = v;
    }
    return out;
  }

  private makeKey(text: string, model: string): string {
    return cacheKey([text, model]);
  }
}

export function hashText(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) throw new Error('Vectors must be same length');
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    dot += av * bv;
    na += av * av;
    nb += bv * bv;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

export function topKSimilar<T>(query: number[], items: { vec: number[]; item: T }[], k: number): { item: T; score: number }[] {
  const scored = items.map((it) => ({ item: it.item, score: cosineSimilarity(query, it.vec) }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, k);
}
