/**
 * Project linter: validates project structure, finds common issues,
 * generates a report that can be fed to the agent.
 */

import * as path from 'node:path';
import * as fs from 'node:fs/promises';

export interface LintIssue {
  severity: 'error' | 'warning' | 'info';
  file: string;
  line?: number;
  message: string;
  rule: string;
}

export interface LintReport {
  root: string;
  filesScanned: number;
  issues: LintIssue[];
  durationMs: number;
  byRule: Record<string, number>;
  bySeverity: Record<'error' | 'warning' | 'info', number>;
}

export interface LinterOptions {
  ignore: RegExp[];
  maxFileSize: number;
  rules: string[];
}

const DEFAULT_IGNORES: RegExp[] = [
  /node_modules/,
  /\.git\//,
  /dist\//,
  /build\//,
  /\.next\//,
  /coverage\//,
  /\.cache\//,
];

const DEFAULT_RULES = [
  'no-todo',
  'no-debugger',
  'no-console-log',
  'no-long-lines',
  'no-trailing-whitespace',
  'no-mixed-tabs',
  'no-large-files',
];

export async function lintProject(cwd: string, opts?: Partial<LinterOptions>): Promise<LintReport> {
  const start = Date.now();
  const merged: LinterOptions = {
    ignore: [...DEFAULT_IGNORES, ...(opts?.ignore ?? [])],
    maxFileSize: opts?.maxFileSize ?? 1_000_000,
    rules: opts?.rules ?? DEFAULT_RULES,
  };
  const issues: LintIssue[] = [];
  let filesScanned = 0;

  await walk(cwd, async (file) => {
    if (merged.ignore.some((rx) => rx.test(file))) return;
    const stat = await fs.stat(file).catch(() => null);
    if (!stat || !stat.isFile()) return;
    if (stat.size > merged.maxFileSize) {
      if (merged.rules.includes('no-large-files')) {
        issues.push({ severity: 'warning', file, message: `File is ${stat.size} bytes`, rule: 'no-large-files' });
      }
      return;
    }
    filesScanned += 1;
    const text = await fs.readFile(file, 'utf-8').catch(() => '');
    if (!text) return;
    scanFile(file, text, issues, merged.rules);
  });

  const byRule: Record<string, number> = {};
  const bySeverity: Record<'error' | 'warning' | 'info', number> = { error: 0, warning: 0, info: 0 };
  for (const i of issues) {
    byRule[i.rule] = (byRule[i.rule] ?? 0) + 1;
    bySeverity[i.severity] += 1;
  }

  return {
    root: cwd,
    filesScanned,
    issues,
    durationMs: Date.now() - start,
    byRule,
    bySeverity,
  };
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
      if (DEFAULT_IGNORES.some((rx) => rx.test(full + '/'))) continue;
      await walk(full, cb);
    } else if (e.isFile()) {
      await cb(full);
    }
  }
}

function scanFile(file: string, text: string, issues: LintIssue[], rules: string[]): void {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    const lineNo = i + 1;
    if (rules.includes('no-todo') && /\bTODO\b/.test(line)) {
      issues.push({ severity: 'info', file, line: lineNo, message: 'TODO found', rule: 'no-todo' });
    }
    if (rules.includes('no-debugger') && /\bdebugger\b/.test(line)) {
      issues.push({ severity: 'warning', file, line: lineNo, message: 'debugger statement', rule: 'no-debugger' });
    }
    if (rules.includes('no-console-log') && /console\.log\(/.test(line) && !file.endsWith('.test.ts')) {
      issues.push({ severity: 'info', file, line: lineNo, message: 'console.log call', rule: 'no-console-log' });
    }
    if (rules.includes('no-long-lines') && line.length > 200) {
      issues.push({ severity: 'info', file, line: lineNo, message: `Line length ${line.length} > 200`, rule: 'no-long-lines' });
    }
    if (rules.includes('no-trailing-whitespace') && /\s+$/.test(line)) {
      issues.push({ severity: 'info', file, line: lineNo, message: 'Trailing whitespace', rule: 'no-trailing-whitespace' });
    }
    if (rules.includes('no-mixed-tabs') && /^\t+ +\t|^ +\t/.test(line)) {
      issues.push({ severity: 'warning', file, line: lineNo, message: 'Mixed tabs and spaces', rule: 'no-mixed-tabs' });
    }
  }
}

export function formatReport(r: LintReport): string {
  const lines: string[] = [];
  lines.push(`# Lint report: ${r.root}`);
  lines.push('');
  lines.push(`- Files scanned: ${r.filesScanned}`);
  lines.push(`- Duration: ${r.durationMs}ms`);
  lines.push(`- Errors: ${r.bySeverity.error}  Warnings: ${r.bySeverity.warning}  Info: ${r.bySeverity.info}`);
  lines.push('');
  for (const i of r.issues) {
    lines.push(`- [${i.severity.toUpperCase()}] ${i.file}${i.line ? `:${i.line}` : ''}  ${i.rule}: ${i.message}`);
  }
  return lines.join('\n');
}
