/**
 * Truncation utilities for long outputs.
 */

export interface TruncateOptions {
  maxChars: number;
  headChars: number;
  tailChars: number;
  marker: string;
  ellipsis?: string;
}

export function truncateMiddle(text: string, opts: TruncateOptions): string {
  if (text.length <= opts.maxChars) return text;
  const head = text.slice(0, opts.headChars);
  const tail = text.slice(-opts.tailChars);
  const marker = `${opts.ellipsis ?? '…'} ${opts.marker} ${opts.ellipsis ?? '…'}`;
  return `${head}\n${marker}\n${tail}`;
}

export function truncateEnd(text: string, maxChars: number, marker = '…[truncated]'): string {
  if (text.length <= maxChars) return text;
  return text.slice(0, maxChars) + marker;
}

export function wordTruncate(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const cut = text.slice(0, maxChars);
  const lastSpace = cut.lastIndexOf(' ');
  return lastSpace > maxChars * 0.6 ? cut.slice(0, lastSpace) + '…' : cut + '…';
}

export function lineTruncate(text: string, maxLines: number): string {
  const lines = text.split('\n');
  if (lines.length <= maxLines) return text;
  return [...lines.slice(0, Math.floor(maxLines / 2)), '…', ...lines.slice(-Math.floor(maxLines / 2))].join('\n');
}
