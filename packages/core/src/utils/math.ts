/**
 * Math helpers used by metrics and embeddings.
 */

export function clamp(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}

export function mean(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

export function median(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  const m = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) return ((sorted[m - 1] ?? 0) + (sorted[m] ?? 0)) / 2;
  return sorted[m] ?? 0;
}

export function variance(xs: readonly number[]): number {
  if (xs.length === 0) return 0;
  const m = mean(xs);
  return xs.reduce((acc, v) => acc + (v - m) * (v - m), 0) / xs.length;
}

export function stddev(xs: readonly number[]): number {
  return Math.sqrt(variance(xs));
}

export function percentile(xs: readonly number[], p: number): number {
  if (xs.length === 0) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * sorted.length)));
  return sorted[idx] ?? 0;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function round(x: number, decimals = 2): number {
  const p = 10 ** decimals;
  return Math.round(x * p) / p;
}

export function sum(xs: readonly number[]): number {
  return xs.reduce((a, b) => a + b, 0);
}
