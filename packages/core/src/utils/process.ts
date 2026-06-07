/**
 * Process helpers: spawn and capture output with sane defaults.
 */

import { spawn, SpawnOptions } from 'node:child_process';

export interface RunOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  input?: string;
  timeoutMs?: number;
  maxBuffer?: number;
  shell?: boolean | string;
}

export interface RunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  signal?: NodeJS.Signals;
  durationMs: number;
}

export function run(cmd: string, args: string[], opts: RunOptions = {}): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const child = spawn(cmd, args, {
      cwd: opts.cwd,
      env: opts.env,
      shell: opts.shell ?? false,
    } as SpawnOptions);
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let stdoutLen = 0;
    let stderrLen = 0;
    const maxBuffer = opts.maxBuffer ?? 10 * 1024 * 1024;
    let timeout: NodeJS.Timeout | null = null;
    if (opts.timeoutMs) {
      timeout = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error(`Process timed out after ${opts.timeoutMs}ms`));
      }, opts.timeoutMs);
    }
    child.stdout?.on('data', (chunk: Buffer) => {
      stdoutLen += chunk.length;
      if (stdoutLen > maxBuffer) {
        child.kill('SIGTERM');
        reject(new Error('stdout exceeded maxBuffer'));
        return;
      }
      stdoutChunks.push(chunk);
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      stderrLen += chunk.length;
      if (stderrLen > maxBuffer) {
        child.kill('SIGTERM');
        reject(new Error('stderr exceeded maxBuffer'));
        return;
      }
      stderrChunks.push(chunk);
    });
    child.on('error', (err) => {
      if (timeout) clearTimeout(timeout);
      reject(err);
    });
    child.on('close', (code, signal) => {
      if (timeout) clearTimeout(timeout);
      resolve({
        stdout: Buffer.concat(stdoutChunks).toString('utf-8'),
        stderr: Buffer.concat(stderrChunks).toString('utf-8'),
        exitCode: code ?? -1,
        ...(signal ? { signal } : {}),
        durationMs: Date.now() - start,
      });
    });
    if (opts.input) child.stdin?.write(opts.input);
    child.stdin?.end();
  });
}
