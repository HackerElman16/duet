/**
 * Tree-sitter-style "find definitions": walks a project looking for top-level
 * declarations matching a name. Lightweight, regex-based; sufficient for
 * small-to-medium repos.
 */

import * as path from 'node:path';
import * as fs from 'node:fs/promises';

export interface Definition {
  file: string;
  line: number;
  column: number;
  name: string;
  kind: 'function' | 'class' | 'interface' | 'type' | 'const' | 'variable' | 'method' | 'unknown';
  signature: string;
}

const RX: { kind: Definition['kind']; rx: RegExp }[] = [
  { kind: 'class', rx: /^(?:export\s+)?(?:abstract\s+)?class\s+(\w+)/ },
  { kind: 'interface', rx: /^(?:export\s+)?interface\s+(\w+)/ },
  { kind: 'type', rx: /^(?:export\s+)?type\s+(\w+)/ },
  { kind: 'function', rx: /^(?:export\s+)?(?:async\s+)?function\s+(\w+)/ },
  { kind: 'method', rx: /^\s+(?:public|private|protected)?\s*(?:static\s+)?(?:async\s+)?(\w+)\s*\(/ },
  { kind: 'const', rx: /^(?:export\s+)?const\s+(\w+)/ },
  { kind: 'variable', rx: /^(?:export\s+)?(?:let|var)\s+(\w+)/ },
];

export async function findDefinitions(cwd: string, name: string, opts?: { ignore?: RegExp[]; max?: number }): Promise<Definition[]> {
  const ignore = opts?.ignore ?? [/node_modules/, /dist/, /build/, /\.git\//];
  const max = opts?.max ?? 200;
  const out: Definition[] = [];
  const rx = new RegExp(`\\b${name}\\b`);
  await walk(cwd, async (file) => {
    if (out.length >= max) return;
    if (ignore.some((r) => r.test(file))) return;
    if (!/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(file)) return;
    const text = await fs.readFile(file, 'utf-8').catch(() => '');
    if (!text) return;
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? '';
      for (const { kind, rx: pattern } of RX) {
        const m = line.match(pattern);
        if (m && m[1] === name) {
          out.push({
            file: path.relative(cwd, file),
            line: i + 1,
            column: (m.index ?? 0) + 1,
            name,
            kind,
            signature: line.trim().slice(0, 200),
          });
          if (out.length >= max) return;
        }
      }
      if (rx.test(line) && out.length < max) {
        // catch-all for references, but only if we haven't found a definition
      }
    }
  });
  return out;
}

async function walk(dir: string, cb: (file: string) => Promise<void>): Promise<void> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (full.includes('node_modules') || full.includes('/.git/')) continue;
      await walk(full, cb);
    } else if (e.isFile()) {
      await cb(full);
    }
  }
}
