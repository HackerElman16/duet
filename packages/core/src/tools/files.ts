/**
 * File system tools: read_file, write_file, edit_file, list_dir, multi_edit.
 * All paths are resolved relative to cwd and bounded by the policy.
 */

import { z } from 'zod';
import * as fs from 'node:fs/promises';
import * as fssync from 'node:fs';
import * as path from 'node:path';
import { buildToolSpec, type RegisteredTool, type ToolContext } from './types.js';
import { PatchError, ToolExecutionError, ToolPermissionDeniedError } from '../errors/index.js';
import { applyUnifiedDiff, buildUnifiedDiff } from './patch.js';

const MAX_FILE_BYTES = 5 * 1024 * 1024;

function resolveSafe(cwd: string, target: string): string {
  const resolved = path.isAbsolute(target) ? path.normalize(target) : path.resolve(cwd, target);
  return resolved;
}

function ensureInside(cwd: string, target: string): void {
  const abs = resolveSafe(cwd, target);
  const rel = path.relative(cwd, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new ToolPermissionDeniedError('fs', `Path escapes cwd: ${target}`);
  }
}

async function readFileBounded(filePath: string): Promise<string> {
  const stat = await fs.stat(filePath);
  if (stat.size > MAX_FILE_BYTES) {
    throw new ToolExecutionError('read_file', `File too large: ${stat.size} bytes`);
  }
  return fs.readFile(filePath, 'utf-8');
}

export const readFileTool: RegisteredTool = {
  name: 'read_file',
  description: 'Read the contents of a file. Returns the content and a line count.',
  destructive: false,
  schema: z.object({
    path: z.string().describe('Path to the file (relative to cwd or absolute)'),
    maxLines: z.number().int().positive().optional().describe('Optional cap on lines returned'),
    fromLine: z.number().int().nonnegative().optional().describe('Start line (0-indexed)'),
  }),
  inputSchema: {},
  validate(args) {
    return this.schema.parse(args);
  },
  spec() {
    return buildToolSpec(this.name, this.description, this.schema);
  },
  formatResult(result) {
    const r = result as { content: string; lineCount: number; truncated: boolean };
    if (r.truncated) {
      return `Read ${r.lineCount} lines (truncated from full file). Use fromLine/maxLines to read more.`;
    }
    return `Read ${r.lineCount} lines from file.`;
  },
  async execute(args, ctx) {
    const a = args as { path: string; maxLines?: number; fromLine?: number };
    ensureInside(ctx.cwd, a.path);
    const filePath = resolveSafe(ctx.cwd, a.path);
    ctx.onActivity?.(`Reading ${a.path}`);
    try {
      const content = await readFileBounded(filePath);
      const lines = content.split('\n');
      const from = a.fromLine ?? 0;
      const to = a.maxLines ? Math.min(lines.length, from + a.maxLines) : lines.length;
      const slice = lines.slice(from, to).join('\n');
      return {
        content: slice,
        lineCount: lines.length,
        returnedLines: to - from,
        truncated: to < lines.length,
        fromLine: from,
      };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new ToolExecutionError('read_file', `File not found: ${a.path}`, e);
      }
      throw e;
    }
  },
};

export const writeFileTool: RegisteredTool = {
  name: 'write_file',
  description:
    'Create or overwrite a file with new content. Destructive: overwrites existing files without warning.',
  destructive: true,
  schema: z.object({
    path: z.string().describe('Path to the file (relative to cwd or absolute)'),
    content: z.string().describe('Full file content to write'),
  }),
  inputSchema: {},
  validate(args) {
    return this.schema.parse(args);
  },
  spec() {
    return buildToolSpec(this.name, this.description, this.schema);
  },
  formatResult(result) {
    const r = result as { path: string; bytes: number };
    return `Wrote ${r.bytes} bytes to ${r.path}`;
  },
  async execute(args, ctx) {
    const a = args as { path: string; content: string };
    ensureInside(ctx.cwd, a.path);
    if (ctx.policy.readOnly) {
      throw new ToolPermissionDeniedError('write_file', 'read-only mode is enabled');
    }
    const filePath = resolveSafe(ctx.cwd, a.path);
    const exists = fssync.existsSync(filePath);
    if (exists) {
      const ok = await ctx.ask(`Overwrite ${a.path}?`);
      if (!ok) throw new ToolPermissionDeniedError('write_file', 'user declined overwrite');
    }
    ctx.onActivity?.(`Writing ${a.path} (${a.content.length} bytes)`);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, a.content, 'utf-8');
    return { path: a.path, bytes: Buffer.byteLength(a.content, 'utf-8') };
  },
};

export const editFileTool: RegisteredTool = {
  name: 'edit_file',
  description:
    'Apply a single text replacement in a file. The old_text must appear exactly once in the file unless replace_all is true.',
  destructive: true,
  schema: z.object({
    path: z.string().describe('Path to the file'),
    old_text: z.string().describe('Exact text to find (must match once unless replace_all)'),
    new_text: z.string().describe('Replacement text'),
    replace_all: z.boolean().optional().default(false).describe('Replace every occurrence'),
  }),
  inputSchema: {},
  validate(args) {
    return this.schema.parse(args);
  },
  spec() {
    return buildToolSpec(this.name, this.description, this.schema);
  },
  formatResult(result) {
    const r = result as { path: string; replacements: number };
    return `Made ${r.replacements} replacement(s) in ${r.path}`;
  },
  async execute(args, ctx) {
    const a = args as {
      path: string;
      old_text: string;
      new_text: string;
      replace_all?: boolean;
    };
    ensureInside(ctx.cwd, a.path);
    if (ctx.policy.readOnly) {
      throw new ToolPermissionDeniedError('edit_file', 'read-only mode is enabled');
    }
    const filePath = resolveSafe(ctx.cwd, a.path);
    const original = await readFileBounded(filePath);
    const occurrences = original.split(a.old_text).length - 1;
    if (occurrences === 0) {
      throw new PatchError(`old_text not found in ${a.path}`, a.path);
    }
    if (occurrences > 1 && !a.replace_all) {
      throw new PatchError(
        `old_text appears ${occurrences} times; set replace_all=true or provide a more specific match`,
        a.path,
      );
    }
    const updated = a.replace_all
      ? original.split(a.old_text).join(a.new_text)
      : original.replace(a.old_text, a.new_text);
    ctx.onActivity?.(`Editing ${a.path} (${a.replace_all ? occurrences : 1} replacement(s))`);
    await fs.writeFile(filePath, updated, 'utf-8');
    return { path: a.path, replacements: a.replace_all ? occurrences : 1 };
  },
};

export const multiEditTool: RegisteredTool = {
  name: 'multi_edit',
  description:
    'Apply multiple text replacements to one or more files atomically. All edits succeed or none are applied (best-effort rollback).',
  destructive: true,
  schema: z.object({
    edits: z
      .array(
        z.object({
          path: z.string(),
          old_text: z.string(),
          new_text: z.string(),
          replace_all: z.boolean().optional().default(false),
        }),
      )
      .min(1)
      .describe('List of edits to apply'),
  }),
  inputSchema: {},
  validate(args) {
    return this.schema.parse(args);
  },
  spec() {
    return buildToolSpec(this.name, this.description, this.schema);
  },
  formatResult(result) {
    const r = result as { appliedEdits: number; files: number };
    return `Applied ${r.appliedEdits} edit(s) across ${r.files} file(s)`;
  },
  async execute(args, ctx) {
    const a = args as {
      edits: { path: string; old_text: string; new_text: string; replace_all?: boolean }[];
    };
    if (ctx.policy.readOnly) {
      throw new ToolPermissionDeniedError('multi_edit', 'read-only mode is enabled');
    }
    for (const e of a.edits) ensureInside(ctx.cwd, e.path);

    // Snapshot originals for rollback
    const snapshot = new Map<string, string>();
    const grouped = new Map<string, typeof a.edits>();
    for (const e of a.edits) {
      const filePath = resolveSafe(ctx.cwd, e.path);
      if (!snapshot.has(filePath)) {
        snapshot.set(filePath, await readFileBounded(filePath));
      }
      if (!grouped.has(filePath)) grouped.set(filePath, []);
      grouped.get(filePath)!.push(e);
    }

    ctx.onActivity?.(`Applying ${a.edits.length} edit(s) across ${grouped.size} file(s)`);

    try {
      let applied = 0;
      for (const [filePath, edits] of grouped) {
        let content = snapshot.get(filePath)!;
        for (const e of edits) {
          const occurrences = content.split(e.old_text).length - 1;
          if (occurrences === 0) {
            throw new PatchError(`old_text not found in ${e.path}`, e.path);
          }
          if (occurrences > 1 && !e.replace_all) {
            throw new PatchError(
              `old_text appears ${occurrences} times in ${e.path}; narrow the match or set replace_all=true`,
              e.path,
            );
          }
          content = e.replace_all
            ? content.split(e.old_text).join(e.new_text)
            : content.replace(e.old_text, e.new_text);
          applied += 1;
        }
        await fs.writeFile(filePath, content, 'utf-8');
      }
      return { appliedEdits: applied, files: grouped.size };
    } catch (e) {
      // Rollback
      for (const [filePath, content] of snapshot) {
        try {
          await fs.writeFile(filePath, content, 'utf-8');
        } catch {
          // best-effort rollback
        }
      }
      throw e;
    }
  },
};

export const listDirTool: RegisteredTool = {
  name: 'list_dir',
  description: 'List the contents of a directory (files and subdirectories, one level).',
  destructive: false,
  schema: z.object({
    path: z.string().default('.').describe('Directory path (default: cwd)'),
    includeHidden: z.boolean().optional().default(false),
  }),
  inputSchema: {},
  validate(args) {
    return this.schema.parse(args);
  },
  spec() {
    return buildToolSpec(this.name, this.description, this.schema);
  },
  formatResult(result) {
    const r = result as { entries: { name: string; type: string }[]; total: number };
    return `Listed ${r.total} entries`;
  },
  async execute(args, ctx) {
    const a = args as { path: string; includeHidden?: boolean };
    ensureInside(ctx.cwd, a.path);
    const dirPath = resolveSafe(ctx.cwd, a.path);
    ctx.onActivity?.(`Listing ${a.path}`);
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    const out = entries
      .filter((e) => a.includeHidden || !e.name.startsWith('.'))
      .map((e) => ({ name: e.name, type: e.isDirectory() ? 'dir' : 'file' }))
      .sort((x, y) => {
        if (x.type !== y.type) return x.type === 'dir' ? -1 : 1;
        return x.name.localeCompare(y.name);
      });
    return { entries: out, total: out.length };
  },
};

export const applyPatchTool: RegisteredTool = {
  name: 'apply_patch',
  description:
    'Apply a unified diff patch (git-style) to a file. The patch must include the file path in its header.',
  destructive: true,
  schema: z.object({
    patch: z.string().describe('Unified diff text including --- /+++ headers'),
    dryRun: z.boolean().optional().default(false).describe('If true, only validate; do not write'),
  }),
  inputSchema: {},
  validate(args) {
    return this.schema.parse(args);
  },
  spec() {
    return buildToolSpec(this.name, this.description, this.schema);
  },
  formatResult(result) {
    const r = result as { path: string; hunks: number; dryRun: boolean };
    return r.dryRun
      ? `Patch for ${r.path} is valid (${r.hunks} hunks).`
      : `Applied ${r.hunks} hunk(s) to ${r.path}`;
  },
  async execute(args, ctx) {
    const a = args as { patch: string; dryRun?: boolean };
    if (ctx.policy.readOnly && !a.dryRun) {
      throw new ToolPermissionDeniedError('apply_patch', 'read-only mode is enabled');
    }
    // Extract target file path from patch header
    const headerMatch = a.patch.match(/^\+\+\+\s+([^\s]+)/m);
    if (!headerMatch) throw new PatchError('Patch is missing +++ header');
    let rawPath = headerMatch[1]!;
    if (rawPath === '/dev/null') throw new PatchError('Patch is creating a file; use write_file');
    // Strip git-style a/ and b/ prefixes
    rawPath = rawPath.replace(/^[ab]\//, '');
    ensureInside(ctx.cwd, rawPath);
    const filePath = resolveSafe(ctx.cwd, rawPath);

    const original = fssync.existsSync(filePath)
      ? await readFileBounded(filePath)
      : '';
    const next = applyUnifiedDiff(original, a.patch);
    if (a.dryRun) {
      const hunks = a.patch.split(/^@@/m).length - 1;
      return { path: rawPath, hunks, dryRun: true };
    }
    if (!a.dryRun && fssync.existsSync(filePath)) {
      const ok = await ctx.ask(`Apply patch to ${rawPath}?`);
      if (!ok) throw new ToolPermissionDeniedError('apply_patch', 'user declined');
    }
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, next, 'utf-8');
    const hunks = a.patch.split(/^@@/m).length - 1;
    ctx.onActivity?.(`Applied patch to ${rawPath} (${hunks} hunks)`);
    return { path: rawPath, hunks, dryRun: false, diff: buildUnifiedDiff(original, next, rawPath) };
  },
};
