/**
 * Common utility helpers: text, paths, time, env, math, json.
 */

import { randomUUID } from 'node:crypto';

export function uid(prefix = 'id'): string {
  return `${prefix}_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

export function nowMs(): number {
  return Date.now();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('aborted'));
      return;
    }
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = (): void => {
      clearTimeout(t);
      reject(new Error('aborted'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function withTimeout<T>(
  p: Promise<T>,
  ms: number,
  signal?: AbortSignal,
): Promise<T> {
  return Promise.race([
    p,
    sleep(ms, signal).then(() => {
      throw new Error(`Operation timed out after ${ms}ms`);
    }),
  ]);
}

export function truncate(s: string, max: number, suffix = '…'): string {
  if (s.length <= max) return s;
  return s.slice(0, Math.max(0, max - suffix.length)) + suffix;
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

export function envFlag(name: string, def = false): boolean {
  const v = process.env[name];
  if (v === undefined) return def;
  return v === '1' || v.toLowerCase() === 'true' || v.toLowerCase() === 'yes';
}

export function envInt(name: string, def: number): number {
  const v = process.env[name];
  if (v === undefined) return def;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : def;
}

export function envStr(name: string, def?: string): string | undefined {
  const v = process.env[name];
  return v === undefined || v === '' ? def : v;
}

export function noColor(): boolean {
  return envFlag('NO_COLOR', false);
}

export function isTty(): boolean {
  return Boolean(process.stdout.isTTY);
}

export function safeJsonParse<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

export function jsonStringify(value: unknown, pretty = false): string {
  return JSON.stringify(value, null, pretty ? 2 : 0);
}

export function normalizePath(p: string): string {
  return p.replace(/\\/g, '/');
}

export function isAbsolutePath(p: string): boolean {
  return p.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(p);
}

export function debounce<T extends (...args: unknown[]) => void>(
  fn: T,
  wait: number,
): T & { cancel: () => void } {
  let timer: NodeJS.Timeout | null = null;
  const debounced = ((...args: unknown[]) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn(...args);
    }, wait);
  }) as T & { cancel: () => void };
  debounced.cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
  return debounced;
}

export function retry<T>(
  fn: () => Promise<T>,
  opts: { max?: number; baseMs?: number; shouldRetry?: (e: unknown) => boolean },
): Promise<T> {
  const max = opts.max ?? 3;
  const baseMs = opts.baseMs ?? 250;
  const should = opts.shouldRetry ?? (() => true);
  return (async () => {
    let lastErr: unknown;
    for (let i = 0; i < max; i++) {
      try {
        return await fn();
      } catch (e) {
        lastErr = e;
        if (i === max - 1 || !should(e)) throw e;
        const wait = baseMs * 2 ** i + Math.random() * baseMs;
        await sleep(wait);
      }
    }
    throw lastErr;
  })();
}

export function* chunked<T>(arr: readonly T[], size: number): Iterable<T[]> {
  if (size <= 0) throw new Error('chunk size must be > 0');
  for (let i = 0; i < arr.length; i += size) {
    yield arr.slice(i, i + size);
  }
}

export function uniq<T>(arr: readonly T[]): T[] {
  return Array.from(new Set(arr));
}

export function groupBy<T, K extends string>(
  arr: readonly T[],
  key: (item: T) => K,
): Record<K, T[]> {
  const out = {} as Record<K, T[]>;
  for (const item of arr) {
    const k = key(item);
    if (!out[k]) out[k] = [];
    out[k].push(item);
  }
  return out;
}

export function diff<T>(a: readonly T[], b: readonly T[]): { added: T[]; removed: T[] } {
  const sb = new Set(b);
  const sa = new Set(a);
  return {
    added: b.filter((x) => !sa.has(x)),
    removed: a.filter((x) => !sb.has(x)),
  };
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ${Math.floor((ms % 60_000) / 1000)}s`;
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return `${h}h ${m}m`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)}GB`;
}

export function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

export function formatUsd(n: number): string {
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

export function snakeToCamel(s: string): string {
  return s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}

export function camelToSnake(s: string): string {
  return s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
}

export function pascalToCamel(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

export function head<T>(arr: readonly T[], n: number): T[] {
  return arr.slice(0, Math.max(0, n));
}

export function tail<T>(arr: readonly T[], n: number): T[] {
  return arr.slice(Math.max(0, arr.length - n));
}

export function last<T>(arr: readonly T[]): T | undefined {
  return arr.length > 0 ? arr[arr.length - 1] : undefined;
}

export function range(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i);
}

export { RateLimiter, type RateLimiterConfig } from './rateLimit.js';
export { LRU } from './lru.js';
export { Emitter, type AsyncEventHandler } from './emitter.js';
export { pLimit, pAll, pQueue, type PLimit } from './pLimit.js';
export { diffLines, diffWords, type DiffLine } from './diff.js';
