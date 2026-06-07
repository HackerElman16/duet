/**
 * Text transformations: case conversion, slug, trim, normalize whitespace.
 */

export function snakeCase(s: string): string {
  return s
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[-\s]+/g, '_')
    .toLowerCase();
}

export function camelCase(s: string): string {
  const parts = s.split(/[-_\s]+/).filter(Boolean);
  return parts
    .map((p, i) => (i === 0 ? p.toLowerCase() : p[0]!.toUpperCase() + p.slice(1).toLowerCase()))
    .join('');
}

export function pascalCase(s: string): string {
  const parts = s.split(/[-_\s]+/).filter(Boolean);
  return parts.map((p) => p[0]!.toUpperCase() + p.slice(1).toLowerCase()).join('');
}

export function kebabCase(s: string): string {
  return s
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[-\s]+/g, '-')
    .toLowerCase();
}

export function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function normalizeWhitespace(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

export function stripAnsi(s: string): string {
  return s.replace(/\x1B\[[0-9;]*[A-Za-z]/g, '');
}

export function truncate(s: string, max: number, marker = '…'): string {
  if (s.length <= max) return s;
  return s.slice(0, max - marker.length) + marker;
}

export function indent(s: string, prefix = '  '): string {
  return s.split('\n').map((l) => prefix + l).join('\n');
}

export function dedent(s: string): string {
  const lines = s.split('\n');
  const min = Math.min(
    ...lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)?.[0].length ?? 0),
  );
  return lines.map((l) => l.slice(min)).join('\n');
}

export function wrapText(s: string, width: number): string {
  const out: string[] = [];
  for (const para of s.split('\n')) {
    if (para.length <= width) {
      out.push(para);
      continue;
    }
    const words = para.split(/\s+/);
    let line = '';
    for (const w of words) {
      if ((line + ' ' + w).trim().length > width) {
        if (line) out.push(line);
        line = w;
      } else {
        line = (line + ' ' + w).trim();
      }
    }
    if (line) out.push(line);
  }
  return out.join('\n');
}
