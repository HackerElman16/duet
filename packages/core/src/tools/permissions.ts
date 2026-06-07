/**
 * Permission system. Resolves a permission decision (allow/ask/deny) for a
 * given tool/path combination based on the configured policy.
 */

import type { PermissionPolicy, ToolSpec } from '../types.js';

export type Decision = 'allow' | 'ask' | 'deny';

export interface PermissionRequest {
  tool: string;
  args: unknown;
  cwd: string;
  destructive: boolean;
}

export function evaluatePermission(
  policy: PermissionPolicy,
  req: PermissionRequest,
): Decision {
  if (policy.readOnly && req.destructive) return 'deny';
  if (policy.sandbox === 'strict' && req.destructive) return 'ask';

  // Check rules in order; first match wins.
  for (const rule of policy.rules) {
    if (!rule.tools.includes(req.tool)) continue;
    if (rule.paths && rule.paths.length > 0) {
      const target = typeof (req.args as { path?: unknown })?.path === 'string'
        ? ((req.args as { path: string }).path)
        : null;
      if (target && !rule.paths.some((p) => matchesPath(target, p))) continue;
    }
    if (rule.action === 'allow') return 'allow';
    if (rule.action === 'deny') return 'deny';
    if (rule.action === 'ask') return 'ask';
  }

  // Trusted folder: auto-allow if cwd is trusted
  if (policy.trustedFolders.length > 0) {
    for (const folder of policy.trustedFolders) {
      if (matchesPath(req.cwd, folder)) return 'allow';
    }
  }

  if (req.destructive) {
    return policy.default === 'deny' ? 'deny' : 'ask';
  }
  return policy.default === 'deny' ? 'deny' : 'allow';
}

function matchesPath(target: string, pattern: string): boolean {
  if (pattern === target) return true;
  if (pattern.endsWith('/**')) {
    const prefix = pattern.slice(0, -3);
    return target.startsWith(prefix);
  }
  if (pattern.startsWith('**/')) {
    const suffix = pattern.slice(3);
    return target.endsWith(suffix);
  }
  return false;
}

export function policyToSummary(policy: PermissionPolicy): string {
  const lines: string[] = [];
  lines.push(`Default: ${policy.default}`);
  lines.push(`Read-only: ${policy.readOnly ? 'yes' : 'no'}`);
  lines.push(`Sandbox: ${policy.sandbox}`);
  if (policy.trustedFolders.length > 0) {
    lines.push(`Trusted folders: ${policy.trustedFolders.join(', ')}`);
  }
  if (policy.rules.length > 0) {
    lines.push(`Rules (${policy.rules.length}):`);
    for (const r of policy.rules) {
      const paths = r.paths?.length ? ` [${r.paths.join(', ')}]` : '';
      lines.push(`  ${r.action} ${r.tools.join(', ')}${paths}`);
    }
  }
  return lines.join('\n');
}

export function filterToolsByPolicy(
  tools: ToolSpec[],
  policy: PermissionPolicy,
): ToolSpec[] {
  if (policy.readOnly) {
    return tools.filter((t) => !/(write|edit|delete|shell|patch)/i.test(t.name));
  }
  return tools;
}
