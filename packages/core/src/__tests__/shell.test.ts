/**
 * Tests for the shell tool.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { runShellTool } from '../tools/shell.js';
import type { ToolContext } from '../tools/types.js';
import type { PermissionPolicy } from '../types.js';

function makePolicy(): PermissionPolicy {
  return {
    default: 'allow',
    rules: [],
    trustedFolders: [],
    readOnly: false,
    sandbox: 'off',
  };
}

let tmp: string;
let ctx: ToolContext;

beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'duet-shell-'));
  ctx = {
    cwd: tmp,
    signal: new AbortController().signal,
    policy: makePolicy(),
    ask: async () => true,
  };
});

afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

describe('run_shell', () => {
  it('runs a simple command', async () => {
    const r = await runShellTool.execute({ command: 'echo hi' }, ctx) as { exitCode: number; stdout: string };
    expect(r.exitCode).toBe(0);
    expect(r.stdout.trim()).toBe('hi');
  });

  it('captures non-zero exit', async () => {
    const r = await runShellTool.execute({ command: 'exit 7' }, ctx) as { exitCode: number };
    expect(r.exitCode).toBe(7);
  });

  it('rejects in read-only mode', async () => {
    ctx.policy.readOnly = true;
    await expect(runShellTool.execute({ command: 'echo x' }, ctx)).rejects.toThrow(/read-only/);
  });

  it('rejects dangerous commands without ask=allow', async () => {
    ctx.ask = async () => false;
    await expect(runShellTool.execute({ command: 'sudo echo x' }, ctx)).rejects.toThrow(/dangerous/);
  });

  it('asks for dangerous command', async () => {
    let asked = false;
    ctx.ask = async () => {
      asked = true;
      return false;
    };
    await expect(runShellTool.execute({ command: 'sudo echo x' }, ctx)).rejects.toThrow();
    expect(asked).toBe(true);
  });

  it('truncates large output', async () => {
    const big = 'x'.repeat(2_000_000);
    const r = await runShellTool.execute({ command: `echo "${big}"` }, ctx) as { stdout: string };
    expect(r.stdout.length).toBeLessThanOrEqual(1_100_000);
  });
});
