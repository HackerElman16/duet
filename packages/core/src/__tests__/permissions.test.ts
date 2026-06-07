/**
 * Tests for the permission system.
 */

import { describe, it, expect } from 'vitest';
import { evaluatePermission, policyToSummary, filterToolsByPolicy } from '../tools/permissions.js';
import type { PermissionPolicy } from '../types.js';

const basePolicy: PermissionPolicy = {
  default: 'ask',
  rules: [],
  trustedFolders: [],
  readOnly: false,
  sandbox: 'loose',
};

describe('permissions', () => {
  it('non-destructive with default allow', () => {
    const p = { ...basePolicy, default: 'allow' as const };
    expect(evaluatePermission(p, { tool: 'read_file', args: {}, cwd: '/x', destructive: false })).toBe('allow');
  });

  it('non-destructive with default deny', () => {
    const p = { ...basePolicy, default: 'deny' as const };
    expect(evaluatePermission(p, { tool: 'read_file', args: {}, cwd: '/x', destructive: false })).toBe('deny');
  });

  it('destructive default ask', () => {
    expect(evaluatePermission(basePolicy, { tool: 'edit_file', args: {}, cwd: '/x', destructive: true })).toBe('ask');
  });

  it('destructive default deny', () => {
    const p = { ...basePolicy, default: 'deny' as const };
    expect(evaluatePermission(p, { tool: 'edit_file', args: {}, cwd: '/x', destructive: true })).toBe('deny');
  });

  it('read-only denies all destructive', () => {
    const p = { ...basePolicy, readOnly: true };
    expect(evaluatePermission(p, { tool: 'edit_file', args: {}, cwd: '/x', destructive: true })).toBe('deny');
  });

  it('allow rule wins over default', () => {
    const p: PermissionPolicy = { ...basePolicy, rules: [{ action: 'allow', tools: ['edit_file'] }] };
    expect(evaluatePermission(p, { tool: 'edit_file', args: {}, cwd: '/x', destructive: true })).toBe('allow');
  });

  it('deny rule wins', () => {
    const p: PermissionPolicy = { ...basePolicy, default: 'allow', rules: [{ action: 'deny', tools: ['run_shell'] }] };
    expect(evaluatePermission(p, { tool: 'run_shell', args: {}, cwd: '/x', destructive: true })).toBe('deny');
  });

  it('trusted folder auto-allows', () => {
    const p: PermissionPolicy = { ...basePolicy, trustedFolders: ['/home/user/proj'] };
    expect(evaluatePermission(p, { tool: 'edit_file', args: {}, cwd: '/home/user/proj', destructive: true })).toBe('allow');
  });

  it('policyToSummary', () => {
    const s = policyToSummary(basePolicy);
    expect(s).toContain('Default: ask');
    expect(s).toContain('Read-only: no');
  });

  it('filterToolsByPolicy in read-only', () => {
    const tools = [
      { name: 'read_file', description: '', inputSchema: {} },
      { name: 'edit_file', description: '', inputSchema: {} },
      { name: 'write_file', description: '', inputSchema: {} },
      { name: 'list_dir', description: '', inputSchema: {} },
    ];
    const out = filterToolsByPolicy(tools, { ...basePolicy, readOnly: true });
    expect(out.map((t) => t.name)).toEqual(['read_file', 'list_dir']);
  });
});
