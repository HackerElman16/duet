/**
 * Cache: disk-based LRU cache with TTL for provider responses, embeddings,
 * and any expensive computation results.
 */

import * as crypto from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

export interface CacheEntry<T> {
  key: string;
  value: T;
  createdAt: number;
  expiresAt: number;
  hits: number;
  size: number;
}

export interface CacheOptions {
  root: string;
  namespace: string;
  ttlMs: number;
  maxEntries: number;
  maxBytes: number;
}

export class DiskLRUCache<T = unknown> {
  private options: CacheOptions;
  private dir: string;
  private index = new Map<string, { size: number; hits: number; expiresAt: number; createdAt: number }>();
  private totalSize = 0;
  private loaded = false;

  constructor(options: Partial<CacheOptions> & { root: string; namespace: string }) {
    this.options = {
      ttlMs: options.ttlMs ?? 1000 * 60 * 60 * 24, // 24h
      maxEntries: options.maxEntries ?? 1000,
      maxBytes: options.maxBytes ?? 100 * 1024 * 1024, // 100MB
      root: options.root,
      namespace: options.namespace,
    };
    this.dir = path.join(options.root, options.namespace);
  }

  private async load(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const idxPath = path.join(this.dir, 'index.json');
      const raw = await fs.readFile(idxPath, 'utf-8');
      const data = JSON.parse(raw) as { entries: [string, { size: number; hits: number; expiresAt: number; createdAt: number }][]; totalSize: number };
      for (const [k, v] of data.entries) this.index.set(k, v);
      this.totalSize = data.totalSize;
    } catch {
      this.index = new Map();
      this.totalSize = 0;
    }
  }

  private async flushIndex(): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true });
    const data = { entries: Array.from(this.index.entries()), totalSize: this.totalSize };
    await fs.writeFile(path.join(this.dir, 'index.json'), JSON.stringify(data), 'utf-8');
  }

  async get(key: string): Promise<T | undefined> {
    await this.load();
    const meta = this.index.get(key);
    if (!meta) return undefined;
    if (meta.expiresAt < Date.now()) {
      await this.delete(key);
      return undefined;
    }
    try {
      const value = await fs.readFile(path.join(this.dir, `${encodeKey(key)}.json`), 'utf-8');
      meta.hits += 1;
      return JSON.parse(value) as T;
    } catch {
      await this.delete(key);
      return undefined;
    }
  }

  async set(key: string, value: T, ttlMs?: number): Promise<void> {
    await this.load();
    const existing = this.index.get(key);
    if (existing) this.totalSize -= existing.size;

    const serialized = JSON.stringify(value);
    const size = Buffer.byteLength(serialized, 'utf-8');
    if (size > this.options.maxBytes) return;

    const ttl = ttlMs ?? this.options.ttlMs;
    const meta = {
      size,
      hits: 0,
      createdAt: Date.now(),
      expiresAt: Date.now() + ttl,
    };
    this.index.set(key, meta);
    this.totalSize += size;

    await fs.mkdir(this.dir, { recursive: true });
    await fs.writeFile(path.join(this.dir, `${encodeKey(key)}.json`), serialized, 'utf-8');

    if (this.index.size > this.options.maxEntries || this.totalSize > this.options.maxBytes) {
      await this.evict();
    }
    await this.flushIndex();
  }

  async delete(key: string): Promise<void> {
    const meta = this.index.get(key);
    if (!meta) return;
    this.index.delete(key);
    this.totalSize -= meta.size;
    await fs.rm(path.join(this.dir, `${encodeKey(key)}.json`), { force: true });
  }

  async clear(): Promise<void> {
    this.index.clear();
    this.totalSize = 0;
    await fs.rm(this.dir, { recursive: true, force: true });
    this.loaded = false;
  }

  async prune(): Promise<number> {
    await this.load();
    const now = Date.now();
    let removed = 0;
    for (const [k, v] of Array.from(this.index.entries())) {
      if (v.expiresAt < now) {
        await this.delete(k);
        removed += 1;
      }
    }
    return removed;
  }

  stats(): { entries: number; sizeBytes: number; maxBytes: number; maxEntries: number } {
    return {
      entries: this.index.size,
      sizeBytes: this.totalSize,
      maxBytes: this.options.maxBytes,
      maxEntries: this.options.maxEntries,
    };
  }

  private async evict(): Promise<void> {
    const sorted = Array.from(this.index.entries()).sort((a, b) => a[1].hits - b[1].hits);
    const target = Math.floor(this.options.maxEntries * 0.8);
    while (this.index.size > target || this.totalSize > this.options.maxBytes) {
      const next = sorted.shift();
      if (!next) break;
      const [key] = next;
      await this.delete(key);
    }
  }
}

export function cacheKey(parts: unknown[]): string {
  const h = crypto.createHash('sha256');
  for (const p of parts) h.update(JSON.stringify(p) + '\n');
  return h.digest('hex');
}

function encodeKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 200);
}
