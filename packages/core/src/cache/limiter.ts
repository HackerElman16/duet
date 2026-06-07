/**
 * Token bucket rate limiter for outbound API calls. Persists state to disk
 * so that limits are respected across process restarts.
 */

import * as fs from 'node:fs/promises';
import * as path from 'node:path';

export interface BucketConfig {
  id: string;
  capacity: number;
  refillPerSec: number;
}

interface BucketState {
  tokens: number;
  lastRefill: number;
}

export class TokenBucketLimiter {
  private buckets = new Map<string, BucketState>();
  private root: string;
  private loaded = false;

  constructor(root: string) {
    this.root = root;
  }

  async load(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = await fs.readFile(path.join(this.root, 'buckets.json'), 'utf-8');
      const data = JSON.parse(raw) as Record<string, BucketState>;
      for (const [k, v] of Object.entries(data)) this.buckets.set(k, v);
    } catch {
      this.buckets = new Map();
    }
  }

  private async save(): Promise<void> {
    await fs.mkdir(this.root, { recursive: true });
    const data: Record<string, BucketState> = {};
    for (const [k, v] of this.buckets.entries()) data[k] = data[k] ?? v;
    const obj: Record<string, BucketState> = {};
    for (const [k, v] of this.buckets.entries()) obj[k] = v;
    await fs.writeFile(path.join(this.root, 'buckets.json'), JSON.stringify(obj), 'utf-8');
  }

  async take(cfg: BucketConfig, n: number): Promise<boolean> {
    await this.load();
    const now = Date.now();
    let b = this.buckets.get(cfg.id);
    if (!b) {
      b = { tokens: cfg.capacity, lastRefill: now };
      this.buckets.set(cfg.id, b);
    }
    const elapsed = (now - b.lastRefill) / 1000;
    b.tokens = Math.min(cfg.capacity, b.tokens + elapsed * cfg.refillPerSec);
    b.lastRefill = now;
    if (b.tokens < n) {
      await this.save();
      return false;
    }
    b.tokens -= n;
    await this.save();
    return true;
  }

  async waitFor(cfg: BucketConfig, n: number, signal?: AbortSignal): Promise<void> {
    while (!(await this.take(cfg, n))) {
      if (signal?.aborted) throw new Error('aborted');
      const deficit = n - (this.buckets.get(cfg.id)?.tokens ?? 0);
      const wait = (deficit / cfg.refillPerSec) * 1000;
      await new Promise((r) => setTimeout(r, Math.min(wait, 1000)));
    }
  }

  reset(id?: string): void {
    if (id) this.buckets.delete(id);
    else this.buckets.clear();
  }

  snapshot(id: string): { tokens: number; capacity?: number } | undefined {
    const b = this.buckets.get(id);
    return b ? { tokens: b.tokens } : undefined;
  }
}
