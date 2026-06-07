/**
 * Shell execution tool. Uses execa for proper process handling, captures
 * stdout/stderr, enforces timeouts, and respects permissions.
 */

import { z } from 'zod';
import { execa, ExecaError } from 'execa';
import { buildToolSpec, type RegisteredTool, type ToolContext } from './types.js';
import {
  ToolExecutionError,
  ToolPermissionDeniedError,
  ToolTimeoutError,
} from '../errors/index.js';

const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_OUTPUT_BYTES = 1024 * 1024;

const DANGEROUS_PATTERNS: { pattern: RegExp; reason: string }[] = [
  { pattern: /\brm\s+-rf\s+[\/~]/, reason: 'recursive delete of root or home' },
  { pattern: /\brm\s+-rf\s+\*/, reason: 'recursive delete with wildcard' },
  { pattern: /\bmkfs\b/, reason: 'filesystem format' },
  { pattern: /\bdd\s+if=/, reason: 'raw disk write' },
  { pattern: /:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/, reason: 'fork bomb' },
  { pattern: /\bcurl\s+[^|]*\|\s*sh\b/, reason: 'curl piped to shell' },
  { pattern: /\bwget\s+[^|]*\|\s*sh\b/, reason: 'wget piped to shell' },
  { pattern: /\bchmod\s+-R\s+777\b/, reason: 'world-writable permissions' },
  { pattern: /\bsudo\b/, reason: 'sudo requires explicit approval' },
];

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max) + `\n... [truncated ${s.length - max} bytes]`;
}

export const runShellTool: RegisteredTool = {
  name: 'run_shell',
  description:
    'Execute a shell command in the working directory. Returns stdout, stderr, and exit code. Use with care; this is a powerful tool.',
  destructive: true,
  schema: z.object({
    command: z.string().describe('Shell command to execute'),
    timeoutMs: z
      .number()
      .int()
      .positive()
      .max(MAX_TIMEOUT_MS)
      .optional()
      .describe('Timeout in milliseconds (default 60s, max 10min)'),
    env: z.record(z.string()).optional().describe('Additional env vars (merged with process.env)'),
  }),
  inputSchema: {},
  validate(args) {
    return this.schema.parse(args);
  },
  spec() {
    return buildToolSpec(this.name, this.description, this.schema);
  },
  formatResult(result) {
    const r = result as {
      command: string;
      exitCode: number;
      timedOut: boolean;
      durationMs: number;
    };
    return `Exit ${r.exitCode} in ${r.durationMs}ms${r.timedOut ? ' (timed out)' : ''}`;
  },
  async execute(args, ctx) {
    const a = args as {
      command: string;
      timeoutMs?: number;
      env?: Record<string, string>;
    };
    if (ctx.policy.readOnly) {
      throw new ToolPermissionDeniedError('run_shell', 'read-only mode is enabled');
    }
    for (const d of DANGEROUS_PATTERNS) {
      if (d.pattern.test(a.command)) {
        const ok = await ctx.ask(
          `Destructive command detected (${d.reason}). Proceed?\n  $ ${a.command}`,
        );
        if (!ok) {
          throw new ToolPermissionDeniedError('run_shell', `dangerous pattern: ${d.reason}`);
        }
        break;
      }
    }
    ctx.onActivity?.(`Running: ${a.command}`);

    const timeout = a.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const start = Date.now();
    try {
      const result = await execa(a.command, {
        shell: true,
        cwd: ctx.cwd,
        env: { ...process.env, ...(a.env ?? {}) },
        timeout,
        reject: false,
        maxBuffer: MAX_OUTPUT_BYTES,
        all: true,
      });
      return {
        command: a.command,
        exitCode: result.exitCode ?? 0,
        timedOut: result.timedOut ?? false,
        durationMs: Date.now() - start,
        stdout: truncate(result.stdout ?? '', MAX_OUTPUT_BYTES),
        stderr: truncate(result.stderr ?? '', MAX_OUTPUT_BYTES),
      };
    } catch (e) {
      if (e instanceof ExecaError) {
        if (e.timedOut) {
          throw new ToolTimeoutError('run_shell', timeout);
        }
        throw new ToolExecutionError('run_shell', e.message, e);
      }
      throw e;
    }
  },
};
