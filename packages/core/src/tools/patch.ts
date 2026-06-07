/**
 * Patch engine. Parses unified diffs (git-style) and applies them to text.
 * Supports add/remove/modify with line-level context.
 */

import { PatchError } from '../errors/index.js';

export interface DiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: string[];
}

export function parseUnifiedDiff(patch: string): { path: string; hunks: DiffHunk[] } {
  const lines = patch.split('\n');
  let path = '';
  const hunks: DiffHunk[] = [];
  let current: DiffHunk | null = null;

  for (const line of lines) {
    if (line.startsWith('--- ')) {
      // old file header
      continue;
    }
    if (line.startsWith('+++ ')) {
      const raw = line.slice(4).trim().split('\t')[0]!;
      // strip a/ and b/ prefixes (git-style)
      path = raw.replace(/^[ab]\//, '');
      continue;
    }
    const m = line.match(/^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s+@@/);
    if (m) {
      if (current) hunks.push(current);
      current = {
        oldStart: parseInt(m[1]!, 10),
        oldLines: m[2] ? parseInt(m[2]!, 10) : 1,
        newStart: parseInt(m[3]!, 10),
        newLines: m[4] ? parseInt(m[4]!, 10) : 1,
        lines: [],
      };
      continue;
    }
    if (current && (line.startsWith(' ') || line.startsWith('+') || line.startsWith('-') || line.startsWith('\\'))) {
      current.lines.push(line);
    }
  }
  if (current) hunks.push(current);
  if (!path) throw new PatchError('No +++ path header found in patch');
  return { path, hunks };
}

export function applyUnifiedDiff(original: string, patch: string): string {
  const { hunks } = parseUnifiedDiff(patch);
  if (hunks.length === 0) return original;
  const origLines = original.split('\n');
  // Apply hunks in reverse so earlier offsets remain valid
  const sorted = hunks.slice().sort((a, b) => b.oldStart - a.oldStart);
  for (const hunk of sorted) {
    const idx = hunk.oldStart - 1;
    const oldSeq: string[] = []; // original (ctx + del) in order
    const newSeq: string[] = []; // replacement (ctx + ins) in order
    for (const l of hunk.lines) {
      if (l.startsWith('\\')) continue;
      if (l.startsWith(' ')) {
        oldSeq.push(l.slice(1));
        newSeq.push(l.slice(1));
      } else if (l.startsWith('+')) {
        newSeq.push(l.slice(1));
      } else if (l.startsWith('-')) {
        oldSeq.push(l.slice(1));
      }
    }
    const actual = origLines.slice(idx, idx + oldSeq.length);
    if (!arraysEqual(oldSeq, actual)) {
      throw new PatchError(
        `Hunk context mismatch at line ${hunk.oldStart}. Expected ${oldSeq.length} lines, got ${actual.length}.`,
      );
    }
    origLines.splice(idx, oldSeq.length, ...newSeq);
  }
  return origLines.join('\n');
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function buildUnifiedDiff(original: string, updated: string, filePath: string): string {
  const a = original.split('\n');
  const b = updated.split('\n');
  const lcs = computeLCS(a, b);
  const ops = backtrack(a, b, lcs);
  const hunks: string[][] = [];
  let current: string[] = [];
  const flush = (): void => {
    if (current.length > 0) {
      hunks.push(current);
      current = [];
    }
  };
  let oldLine = 1;
  let newLine = 1;
  for (const op of ops) {
    if (op === 'equal') {
      current.push(` ${a[oldLine - 1] ?? ''}`);
      oldLine += 1;
      newLine += 1;
    } else if (op === 'delete') {
      current.push(`-${a[oldLine - 1] ?? ''}`);
      oldLine += 1;
    } else if (op === 'insert') {
      current.push(`+${b[newLine - 1] ?? ''}`);
      newLine += 1;
    }
  }
  flush();
  let out = `--- a/${filePath}\n+++ b/${filePath}\n`;
  for (const h of hunks) {
    out += `@@ -1,${a.length} +1,${b.length} @@\n`;
    out += h.join('\n') + '\n';
  }
  return out;
}

type Op = 'equal' | 'insert' | 'delete';

function computeLCS(a: string[], b: string[]): number[][] {
  const m = a.length;
  const n = b.length;
  const t: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i < m; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if (a[i] === b[j]) t[i + 1]![j + 1] = (t[i]![j] ?? 0) + 1;
      else t[i + 1]![j + 1] = Math.max(t[i + 1]![j] ?? 0, t[i]![j + 1] ?? 0);
    }
  }
  return t;
}

function backtrack(a: string[], b: string[], lcs: number[][]): Op[] {
  const ops: Op[] = [];
  let i = a.length;
  let j = b.length;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      ops.push('equal');
      i -= 1;
      j -= 1;
    } else if ((lcs[i - 1]?.[j] ?? 0) >= (lcs[i]?.[j - 1] ?? 0)) {
      ops.push('delete');
      i -= 1;
    } else {
      ops.push('insert');
      j -= 1;
    }
  }
  while (i > 0) {
    ops.push('delete');
    i -= 1;
  }
  while (j > 0) {
    ops.push('insert');
    j -= 1;
  }
  return ops.reverse();
}
