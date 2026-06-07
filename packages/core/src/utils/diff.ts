/**
 * Diff helpers for line- and word-level comparisons used by the diff viewer.
 */

export type DiffLine = { kind: 'add' | 'remove' | 'equal' | 'change'; text: string };

export function diffLines(a: string, b: string): DiffLine[] {
  const aLines = a.split('\n');
  const bLines = b.split('\n');
  const n = aLines.length;
  const m = bLines.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      if (aLines[i - 1] === bLines[j - 1]) dp[i]![j] = (dp[i - 1]![j - 1] ?? 0) + 1;
      else dp[i]![j] = Math.max(dp[i - 1]![j] ?? 0, dp[i]![j - 1] ?? 0);
    }
  }
  const ops: DiffLine[] = [];
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (aLines[i - 1] === bLines[j - 1]) {
      ops.push({ kind: 'equal', text: aLines[i - 1]! });
      i--;
      j--;
    } else if ((dp[i - 1]![j] ?? 0) >= (dp[i]![j - 1] ?? 0)) {
      ops.push({ kind: 'remove', text: aLines[i - 1]! });
      i--;
    } else {
      ops.push({ kind: 'add', text: bLines[j - 1]! });
      j--;
    }
  }
  while (i > 0) {
    ops.push({ kind: 'remove', text: aLines[i - 1]! });
    i--;
  }
  while (j > 0) {
    ops.push({ kind: 'add', text: bLines[j - 1]! });
    j--;
  }
  return ops.reverse();
}

export function diffWords(a: string, b: string): DiffLine[] {
  const aTokens = a.split(/(\s+)/);
  const bTokens = b.split(/(\s+)/);
  const n = aTokens.length;
  const m = bTokens.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      if (aTokens[i - 1] === bTokens[j - 1]) dp[i]![j] = (dp[i - 1]![j - 1] ?? 0) + 1;
      else dp[i]![j] = Math.max(dp[i - 1]![j] ?? 0, dp[i]![j - 1] ?? 0);
    }
  }
  const ops: DiffLine[] = [];
  let i = n;
  let j = m;
  while (i > 0 && j > 0) {
    if (aTokens[i - 1] === bTokens[j - 1]) {
      ops.push({ kind: 'equal', text: aTokens[i - 1]! });
      i--;
      j--;
    } else if ((dp[i - 1]![j] ?? 0) >= (dp[i]![j - 1] ?? 0)) {
      ops.push({ kind: 'remove', text: aTokens[i - 1]! });
      i--;
    } else {
      ops.push({ kind: 'add', text: bTokens[j - 1]! });
      j--;
    }
  }
  while (i > 0) {
    ops.push({ kind: 'remove', text: aTokens[i - 1]! });
    i--;
  }
  while (j > 0) {
    ops.push({ kind: 'add', text: bTokens[j - 1]! });
    j--;
  }
  return ops.reverse();
}
