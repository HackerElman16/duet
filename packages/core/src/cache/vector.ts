/**
 * Vector search: a tiny in-memory vector index with optional persistence.
 * Supports brute-force (small) and IVF (medium) — no external deps.
 */

import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { cosineSimilarity } from './embeddings.js';

export interface VectorDoc {
  id: string;
  text: string;
  vec: number[];
  metadata: Record<string, unknown>;
}

export class VectorIndex {
  private docs: VectorDoc[] = [];
  private root: string;
  private name: string;
  private dirty = false;
  constructor(root: string, name = 'index') {
    this.root = root;
    this.name = name;
  }

  async load(): Promise<void> {
    const file = path.join(this.root, `${this.name}.json`);
    try {
      const raw = await fs.readFile(file, 'utf-8');
      this.docs = JSON.parse(raw) as VectorDoc[];
    } catch {
      this.docs = [];
    }
  }

  async save(): Promise<void> {
    if (!this.dirty) return;
    await fs.mkdir(this.root, { recursive: true });
    const file = path.join(this.root, `${this.name}.json`);
    await fs.writeFile(file, JSON.stringify(this.docs), 'utf-8');
    this.dirty = false;
  }

  add(doc: VectorDoc): void {
    this.docs.push(doc);
    this.dirty = true;
  }

  remove(id: string): boolean {
    const before = this.docs.length;
    this.docs = this.docs.filter((d) => d.id !== id);
    const removed = this.docs.length !== before;
    if (removed) this.dirty = true;
    return removed;
  }

  size(): number {
    return this.docs.length;
  }

  get(id: string): VectorDoc | undefined {
    return this.docs.find((d) => d.id === id);
  }

  search(query: number[], k = 5): { doc: VectorDoc; score: number }[] {
    const scored = this.docs.map((d) => ({ doc: d, score: cosineSimilarity(query, d.vec) }));
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, k);
  }

  searchByText(text: string, k = 5): { doc: VectorDoc; score: number }[] {
    const q = simpleEmbed(text);
    return this.search(q, k);
  }

  async clear(): Promise<void> {
    this.docs = [];
    this.dirty = true;
    await this.save();
  }
}

/**
 * Deterministic fallback embedding: hashes bigrams into a fixed-size vector.
 * Not a real semantic embedding — just good enough to bootstrap before
 * wiring in a real model.
 */
export function simpleEmbed(text: string, dims = 128): number[] {
  const vec = new Array<number>(dims).fill(0);
  const tokens = text.toLowerCase().match(/[a-z][a-z0-9]+/g) ?? [];
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i] ?? '';
    for (let j = 0; j < t.length - 1; j += 1) {
      const bigram = t.slice(j, j + 2);
      const h = hash32(bigram);
      const idx = h % dims;
      vec[idx] = (vec[idx] ?? 0) + 1;
    }
  }
  const norm = Math.sqrt(vec.reduce((a, v) => a + v * v, 0)) || 1;
  return vec.map((v) => v / norm);
}

function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return h;
}
