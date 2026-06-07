/**
 * Diff renderers: turn diff results into terminal-friendly text or HTML.
 */

import { diffLines, diffWords, type Change } from 'diff';

export interface RenderedDiff {
  text: string;
  hunks: { kind: 'add' | 'remove' | 'context'; text: string; oldLine?: number; newLine?: number }[];
  stats: { added: number; removed: number; unchanged: number };
}

export function renderDiff(oldText: string, newText: string, opts?: { context?: number; words?: boolean }): RenderedDiff {
  const changes = opts?.words ? diffWords(oldText, newText) : diffLines(oldText, newText);
  const hunks: RenderedDiff['hunks'] = [];
  let oldLine = 1;
  let newLine = 1;
  let added = 0;
  let removed = 0;
  let unchanged = 0;
  for (const change of changes) {
    const lines = change.value.split('\n');
    if (lines[lines.length - 1] === '') lines.pop();
    for (const line of lines) {
      if (change.added) {
        hunks.push({ kind: 'add', text: line, newLine });
        newLine += 1;
        added += 1;
      } else if (change.removed) {
        hunks.push({ kind: 'remove', text: line, oldLine });
        oldLine += 1;
        removed += 1;
      } else {
        hunks.push({ kind: 'context', text: line, oldLine, newLine });
        oldLine += 1;
        newLine += 1;
        unchanged += 1;
      }
    }
  }
  const text = hunks.map((h) => `${formatHunkMarker(h)} ${h.text}`).join('\n');
  return { text, hunks, stats: { added, removed, unchanged } };
}

function formatHunkMarker(h: { kind: 'add' | 'remove' | 'context' }): string {
  return h.kind === 'add' ? '+' : h.kind === 'remove' ? '-' : ' ';
}

export function diffStats(changes: Change[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const c of changes) {
    // count non-empty trailing newlines; treat value as a stream of lines
    const endsWithNewline = c.value.endsWith('\n');
    const parts = c.value.split('\n');
    const lineCount = endsWithNewline ? parts.length - 1 : parts.length;
    if (c.added) added += lineCount;
    if (c.removed) removed += lineCount;
  }
  return { added, removed };
}
