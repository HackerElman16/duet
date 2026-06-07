/**
 * Environment helpers: read env vars with type coercion and defaults.
 */

export function envStr(name: string, fallback?: string): string | undefined {
  const v = process.env[name];
  return v === undefined || v === '' ? fallback : v;
}

export function envInt(name: string, fallback: number): number {
  const v = process.env[name];
  if (v === undefined) return fallback;
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? fallback : n;
}

export function envFloat(name: string, fallback: number): number {
  const v = process.env[name];
  if (v === undefined) return fallback;
  const n = parseFloat(v);
  return Number.isNaN(n) ? fallback : n;
}

export function envFlag(name: string, fallback = false): boolean {
  const v = process.env[name];
  if (v === undefined) return fallback;
  return v === '1' || v.toLowerCase() === 'true' || v.toLowerCase() === 'yes';
}

export function envList(name: string, sep = ',', fallback: string[] = []): string[] {
  const v = process.env[name];
  if (!v) return fallback;
  return v.split(sep).map((s) => s.trim()).filter(Boolean);
}

export function hasEnv(...names: string[]): boolean {
  return names.some((n) => !!process.env[n] && process.env[n] !== '');
}
