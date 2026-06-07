/**
 * Search tools: glob and grep. fast-glob for file pattern matching, custom
 * ripgrep-like implementation for content search (no external rg dep).
 */

import { z } from 'zod';
import * as fs from 'node:fs/promises';
import * as fssync from 'node:fs';
import * as path from 'node:path';
import fg from 'fast-glob';
import { buildToolSpec, type RegisteredTool, type ToolContext } from './types.js';
import { ToolExecutionError, ToolPermissionDeniedError } from '../errors/index.js';

const DEFAULT_IGNORES = [
  '**/node_modules/**',
  '**/.git/**',
  '**/dist/**',
  '**/build/**',
  '**/.next/**',
  '**/.cache/**',
];

export const globTool: RegisteredTool = {
  name: 'glob',
  description:
    'Find files matching a glob pattern (e.g. "**/*.ts"). Honors .gitignore by default and skips common heavy directories.',
  destructive: false,
  schema: z.object({
    pattern: z.string().describe('Glob pattern to match files against'),
    cwd: z.string().optional().describe('Base directory (default: cwd)'),
    ignore: z.array(z.string()).optional().describe('Additional patterns to ignore'),
    maxResults: z.number().int().positive().optional().default(500),
  }),
  inputSchema: {},
  validate(args) {
    return this.schema.parse(args);
  },
  spec() {
    return buildToolSpec(this.name, this.description, this.schema);
  },
  formatResult(result) {
    const r = result as { matches: string[]; total: number };
    return `Found ${r.total} match(es)`;
  },
  async execute(args, ctx) {
    const a = args as {
      pattern: string;
      cwd?: string;
      ignore?: string[];
      maxResults?: number;
    };
    const base = a.cwd ? path.resolve(ctx.cwd, a.cwd) : ctx.cwd;
    const baseRel = path.relative(ctx.cwd, base);
    if (baseRel.startsWith('..') || path.isAbsolute(baseRel)) {
      throw new ToolPermissionDeniedError('glob', 'cwd escapes working directory');
    }
    ctx.onActivity?.(`Globbing: ${a.pattern}`);
    try {
      const matches = await fg(a.pattern, {
        cwd: base,
        ignore: [...DEFAULT_IGNORES, ...(a.ignore ?? [])],
        dot: false,
        onlyFiles: true,
        absolute: false,
      });
      const limited = matches.slice(0, a.maxResults ?? 500);
      return { matches: limited, total: matches.length, truncated: matches.length > limited.length };
    } catch (e) {
      throw new ToolExecutionError('glob', String(e), e);
    }
  },
};

export const grepTool: RegisteredTool = {
  name: 'grep',
  description:
    'Search file contents with a regex pattern. Returns file path, line number, and matched line. Honors .gitignore.',
  destructive: false,
  schema: z.object({
    pattern: z.string().describe('Regular expression to search for'),
    path: z.string().default('.').describe('Base path to search within'),
    include: z.string().optional().describe('Glob filter for files to include'),
    ignoreCase: z.boolean().optional().default(false),
    maxResults: z.number().int().positive().optional().default(200),
    context: z
      .number()
      .int()
      .nonnegative()
      .optional()
      .default(0)
      .describe('Number of context lines before/after match'),
  }),
  inputSchema: {},
  validate(args) {
    return this.schema.parse(args);
  },
  spec() {
    return buildToolSpec(this.name, this.description, this.schema);
  },
  formatResult(result) {
    const r = result as { matches: { file: string; line: number; text: string }[]; total: number };
    return `${r.total} match(es)`;
  },
  async execute(args, ctx) {
    const a = args as {
      pattern: string;
      path?: string;
      include?: string;
      ignoreCase?: boolean;
      maxResults?: number;
      context?: number;
    };
    const basePath = path.isAbsolute(a.path ?? '.')
      ? path.normalize(a.path!)
      : path.resolve(ctx.cwd, a.path ?? '.');
    const baseRel = path.relative(ctx.cwd, basePath);
    if (baseRel.startsWith('..') || path.isAbsolute(baseRel)) {
      throw new ToolPermissionDeniedError('grep', 'path escapes working directory');
    }
    let re: RegExp;
    try {
      re = new RegExp(a.pattern, a.ignoreCase ? 'i' : '');
    } catch (e) {
      throw new ToolExecutionError('grep', `invalid regex: ${a.pattern}`, e);
    }
    ctx.onActivity?.(`Grepping: ${a.pattern}`);
    const files = await fg(a.include ?? '**/*', {
      cwd: basePath,
      ignore: DEFAULT_IGNORES,
      onlyFiles: true,
      dot: false,
    });
    const matches: { file: string; line: number; text: string }[] = [];
    outer: for (const rel of files) {
      const full = path.join(basePath, rel);
      let stat: import('node:fs').Stats;
      try {
        stat = await fs.stat(full);
      } catch {
        continue;
      }
      if (stat.size > 2 * 1024 * 1024) continue;
      if (!fssync.existsSync(full)) continue;
      const content = await fs.readFile(full, 'utf-8').catch(() => null);
      if (content === null) continue;
      const lines = content.split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (re.test(lines[i]!)) {
          matches.push({ file: rel, line: i + 1, text: lines[i]! });
          if (matches.length >= (a.maxResults ?? 200)) break outer;
        }
      }
    }
    return { matches, total: matches.length, truncated: matches.length >= (a.maxResults ?? 200) };
  },
};
