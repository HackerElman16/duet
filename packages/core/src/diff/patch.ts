/**
 * Patch parser/serializer. Builds and applies unified diffs without
 * dependencies on git.
 */

export interface Hunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: string[];
}

export interface ParsedPatch {
  oldFile: string;
  newFile: string;
  hunks: Hunk[];
}

export function parsePatch(text: string): ParsedPatch[] {
  const lines = text.split(/\r?\n/);
  const patches: ParsedPatch[] = [];
  let current: ParsedPatch | null = null;
  for (const line of lines) {
    if (line.startsWith('--- ')) {
      if (current) patches.push(current);
      current = { oldFile: line.slice(4), newFile: '', hunks: [] };
    } else if (line.startsWith('+++ ') && current) {
      current.newFile = line.slice(4);
    } else if (line.startsWith('@@') && current) {
      const m = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
      if (m) {
        current.hunks.push({
          oldStart: parseInt(m[1] ?? '0', 10),
          oldLines: parseInt(m[2] ?? '1', 10),
          newStart: parseInt(m[3] ?? '0', 10),
          newLines: parseInt(m[4] ?? '1', 10),
          lines: [],
        });
      }
    } else if (current && current.hunks.length > 0) {
      const hunk = current.hunks[current.hunks.length - 1]!;
      if (line.startsWith('+') || line.startsWith('-') || line.startsWith(' ')) {
        hunk.lines.push(line);
      }
      // ignore other lines (e.g., trailing newline, "\ No newline at end of file")
    }
  }
  if (current) patches.push(current);
  return patches;
}

export function applyPatch(original: string, patch: string): string {
  const patches = parsePatch(patch);
  if (patches.length === 0) return original;
  const first = patches[0]!;
  const lines = original.split('\n');
  // apply hunks in reverse order to preserve line numbers
  const sortedHunks = [...first.hunks].sort((a, b) => b.oldStart - a.oldStart);
  for (const hunk of sortedHunks) {
    const start = hunk.oldStart - 1;
    // count old-side lines (context ' ' + deletion '-')
    const removeCount = hunk.lines.filter((l) => l.startsWith(' ') || l.startsWith('-')).length;
    // build replacement: keep context lines, add new lines
    const replacement: string[] = [];
    for (const l of hunk.lines) {
      if (l.startsWith('+')) replacement.push(l.slice(1));
      else if (l.startsWith(' ')) replacement.push(l.slice(1));
      // '-' lines are skipped (deleted)
    }
    if (start < 0) {
      lines.unshift(...replacement);
    } else {
      lines.splice(start, removeCount, ...replacement);
    }
  }
  return lines.join('\n');
}

export function buildPatch(oldFile: string, newFile: string, oldText: string, newText: string): string {
  const oldLines = oldText.split('\n');
  const newLines = newText.split('\n');
  const lcs = lcsTable(oldLines, newLines);
  const hunks = buildHunks(oldLines, newLines, lcs);
  const out: string[] = [`--- ${oldFile}`, `+++ ${newFile}`];
  for (const h of hunks) {
    out.push(`@@ -${h.oldStart},${h.oldLines} +${h.newStart},${h.newLines} @@`);
    for (const l of h.lines) out.push(l);
  }
  return out.join('\n');
}

function lcsTable(a: string[], b: string[]): number[][] {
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

function buildHunks(a: string[], b: string[], lcs: number[][]): Hunk[] {
  const hunks: Hunk[] = [];
  let i = a.length;
  let j = b.length;
  const lines: { op: '+' | '-' | ' '; text: string }[] = [];
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      lines.push({ op: ' ', text: a[i - 1]! });
      i -= 1;
      j -= 1;
    } else if ((lcs[i - 1]?.[j] ?? 0) >= (lcs[i]?.[j - 1] ?? 0)) {
      lines.push({ op: '-', text: a[i - 1]! });
      i -= 1;
    } else {
      lines.push({ op: '+', text: b[j - 1]! });
      j -= 1;
    }
  }
  while (i > 0) {
    lines.push({ op: '-', text: a[i - 1]! });
    i -= 1;
  }
  while (j > 0) {
    lines.push({ op: '+', text: b[j - 1]! });
    j -= 1;
  }
  lines.reverse();
  // group into hunks with 3 lines of context
  const ctx = 3;
  let oldLine = 1;
  let newLine = 1;
  let cur: Hunk | null = null;
  for (const l of lines) {
    if (l.op === ' ') {
      if (cur) {
        cur.lines.push(' ' + l.text);
        oldLine += 1;
        newLine += 1;
        cur.oldLines += 1;
        cur.newLines += 1;
      } else {
        oldLine += 1;
        newLine += 1;
      }
    } else {
      if (!cur) {
        const start = Math.max(1, oldLine - ctx);
        cur = { oldStart: start, oldLines: 0, newStart: start, newLines: 0, lines: [] };
        // pad leading context
        for (let k = 0; k < oldLine - start; k += 1) {
          cur.lines.push(' ' + (a[start - 1 + k] ?? ''));
        }
        cur.oldLines += oldLine - start;
        cur.newLines += oldLine - start;
        hunks.push(cur);
      }
      if (l.op === '-') {
        cur.lines.push('-' + l.text);
        cur.oldLines += 1;
        oldLine += 1;
      } else {
        cur.lines.push('+' + l.text);
        cur.newLines += 1;
        newLine += 1;
      }
    }
  }
  return hunks;
}
