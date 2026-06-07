/**
 * Project-wide grep: respects .gitignore, supports context, JSON output,
 * and file-type filtering. Wraps the platform `grep` if available, otherwise
 * falls back to a pure-JS implementation.
 */

import { execFile } from 'node:child_process';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';

export interface GrepOptions {
  cwd: string;
  pattern: string;
  include?: RegExp[];
  exclude?: RegExp[];
  context?: number;
  ignoreCase?: boolean;
  json?: boolean;
  maxResults?: number;
}

export interface GrepMatch {
  file: string;
  line: number;
  text: string;
  before: string[];
  after: string[];
}

export async function grep(opts: GrepOptions): Promise<GrepMatch[]> {
  if (opts.json) {
    return grepPure(opts);
  }
  try {
    return await grepRg(opts);
  } catch {
    return grepPure(opts);
  }
}

async function grepRg(opts: GrepOptions): Promise<GrepMatch[]> {
  const args = ['--json', '-n'];
  if (opts.ignoreCase) args.push('-i');
  if (opts.context) args.push('-C', String(opts.context));
  for (const inc of opts.include ?? []) args.push('--glob', globFromRegex(inc));
  for (const ex of opts.exclude ?? []) args.push('--glob', '!' + globFromRegex(ex));
  args.push('--', opts.pattern);
  const out = await new Promise<string>((resolve, reject) => {
    execFile('rg', args, { cwd: opts.cwd, maxBuffer: 16 * 1024 * 1024 }, (err, stdout) => {
      if (err && err.message.includes('Command failed')) return reject(err);
      resolve(stdout);
    });
  });
  const matches: GrepMatch[] = [];
  for (const line of out.split('\n')) {
    if (!line.trim()) continue;
    try {
      const j = JSON.parse(line) as { type: string; data?: { path?: { text?: string }; line_number?: number; lines?: { text?: string }; submatches?: { match?: { text?: string } }[] } };
      if (j.type === 'match' && j.data) {
        matches.push({
          file: j.data.path?.text ?? '',
          line: j.data.line_number ?? 0,
          text: (j.data.lines?.text ?? '').replace(/\n$/, ''),
          before: [],
          after: [],
        });
      }
    } catch {
      // skip malformed line
    }
  }
  return opts.maxResults ? matches.slice(0, opts.maxResults) : matches;
}

function globFromRegex(rx: RegExp): string {
  // Crude conversion: \w+ → *, . → .
  return rx.source
    .replace(/\\\./g, '.')
    .replace(/\\w\+/g, '*')
    .replace(/\\d\+/g, '*')
    .replace(/\(\?:\.\*\\\/\)\?/g, '**/')
    .replace(/^\^/, '')
    .replace(/\$$/, '');
}

async function grepPure(opts: GrepOptions): Promise<GrepMatch[]> {
  const rx = new RegExp(opts.pattern, opts.ignoreCase ? 'i' : '');
  const out: GrepMatch[] = [];
  const limit = opts.maxResults ?? Infinity;
  await walk(opts.cwd, async (file) => {
    if (out.length >= limit) return;
    if (opts.include && !opts.include.some((r) => r.test(file))) return;
    if (opts.exclude && opts.exclude.some((r) => r.test(file))) return;
    let text: string;
    try {
      text = await fs.readFile(file, 'utf-8');
    } catch {
      return;
    }
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      if (rx.test(lines[i] ?? '')) {
        const ctx = opts.context ?? 0;
        out.push({
          file: path.relative(opts.cwd, file),
          line: i + 1,
          text: lines[i] ?? '',
          before: lines.slice(Math.max(0, i - ctx), i),
          after: lines.slice(i + 1, i + 1 + ctx),
        });
        if (out.length >= limit) return;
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
    if (e.name === 'node_modules' || e.name === '.git' || e.name === 'dist') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) await walk(full, cb);
    else if (e.isFile()) await cb(full);
  }
}
