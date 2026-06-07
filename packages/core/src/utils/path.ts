/**
 * Path utilities: normalization, expansion, security checks, project-relative
 * path resolution.
 */

import * as path from 'node:path';
import * as os from 'node:os';

export function expandHome(p: string): string {
  if (p === '~') return os.homedir();
  if (p.startsWith('~/')) return path.join(os.homedir(), p.slice(2));
  return p;
}

export function normalize(p: string): string {
  return path.normalize(expandHome(p));
}

export function isAbsolute(p: string): boolean {
  return path.isAbsolute(expandHome(p));
}

export function relative(from: string, to: string): string {
  return path.relative(expandHome(from), expandHome(to));
}

export function isInside(parent: string, child: string): boolean {
  const rel = path.relative(parent, child);
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

const DANGEROUS = ['/etc', '/var', '/usr', '/boot', '/sys', '/proc', '/dev', '/bin', '/sbin'];

export function isDangerousPath(p: string): boolean {
  const n = normalize(p);
  return DANGEROUS.some((d) => n === d || n.startsWith(d + '/'));
}

export function safeRelative(from: string, to: string): string {
  const n = normalize(to);
  if (isDangerousPath(n)) return n;
  return path.relative(expandHome(from), n);
}

export function displayPath(p: string, cwd: string): string {
  const abs = path.isAbsolute(p) ? p : path.join(cwd, p);
  const rel = path.relative(cwd, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return abs;
  return rel;
}

export function splitPath(p: string): string[] {
  return p.split(/[/\\]/).filter(Boolean);
}

export function joinPath(...parts: string[]): string {
  return path.join(...parts);
}

export function isHidden(p: string): boolean {
  const parts = splitPath(p);
  return parts.some((part) => part.startsWith('.'));
}
