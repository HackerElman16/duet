/**
 * Sandbox helpers: ensures operations stay within a designated directory tree,
 * enforces a coarse path allow-list, and supports a strict mode that blocks
 * any non-allowlisted operation.
 */

import * as path from 'node:path';
import { ToolPermissionDeniedError } from '../errors/index.js';

export interface SandboxConfig {
  root: string;
  mode: 'off' | 'loose' | 'strict';
  additionalRoots?: string[];
  blockPatterns?: RegExp[];
}

const DEFAULT_BLOCKS: RegExp[] = [
  /(^|\/)\.ssh(\/|$)/,
  /(^|\/)\.aws(\/|$)/,
  /(^|\/)\.gnupg(\/|$)/,
  /(^|\/)\.npmrc$/,
  /(^|\/)\.env$/,
  /(^|\/)\.env\.local$/,
];

export function checkSandbox(cfg: SandboxConfig, target: string): void {
  if (cfg.mode === 'off') return;
  const abs = path.resolve(cfg.root, target);
  if (!isWithin(abs, cfg.root) && !(cfg.additionalRoots ?? []).some((r) => isWithin(abs, r))) {
    throw new ToolPermissionDeniedError('sandbox', `Path ${target} is outside sandbox root`);
  }
  for (const block of [...DEFAULT_BLOCKS, ...(cfg.blockPatterns ?? [])]) {
    if (block.test(abs)) {
      throw new ToolPermissionDeniedError('sandbox', `Path matches blocked pattern: ${block}`);
    }
  }
}

function isWithin(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return !rel.startsWith('..') && !path.isAbsolute(rel);
}

export function describeSandbox(cfg: SandboxConfig): string {
  return `Sandbox(${cfg.mode}) at ${cfg.root}${cfg.additionalRoots?.length ? ` +${cfg.additionalRoots.length} extra` : ''}`;
}
