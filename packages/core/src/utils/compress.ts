/**
 * Compression helpers: gzip / gunzip for cache entries.
 */

import { gzipSync, gunzipSync, brotliCompressSync, brotliDecompressSync, deflateSync, inflateSync } from 'node:zlib';

export type Compression = 'none' | 'gzip' | 'brotli' | 'deflate';

export function compress(data: string, algo: Compression = 'gzip'): Buffer {
  const buf = Buffer.from(data, 'utf-8');
  switch (algo) {
    case 'gzip':
      return gzipSync(buf);
    case 'brotli':
      return brotliCompressSync(buf);
    case 'deflate':
      return deflateSync(buf);
    default:
      return buf;
  }
}

export function decompress(data: Buffer, algo: Compression): string {
  switch (algo) {
    case 'gzip':
      return gunzipSync(data).toString('utf-8');
    case 'brotli':
      return brotliDecompressSync(data).toString('utf-8');
    case 'deflate':
      return inflateSync(data).toString('utf-8');
    default:
      return data.toString('utf-8');
  }
}

export function pickCompression(text: string): Compression {
  // Heuristic: use brotli for large text, gzip for medium, none for small.
  if (text.length < 1024) return 'none';
  if (text.length < 100_000) return 'gzip';
  return 'brotli';
}
