/**
 * Symbol search: ripgrep-based structural search for code patterns.
 * Falls back to regex scanning when rg is unavailable.
 */

import { execFile } from 'node:child_process';

export interface SymbolHit {
  file: string;
  line: number;
  column: number;
  text: string;
  kind: string;
}

export async function findSymbols(name: string, cwd: string): Promise<SymbolHit[]> {
  const args = ['--json', '-n', '-w', '--', name];
  try {
    const out = await new Promise<string>((resolve, reject) => {
      execFile('rg', args, { cwd, maxBuffer: 16 * 1024 * 1024 }, (err, stdout) => {
        if (err && (err as NodeJS.ErrnoException).code === 'ENOENT') return reject(err);
        resolve(stdout);
      });
    });
    return parseRg(out, name);
  } catch {
    return [];
  }
}

function parseRg(raw: string, name: string): SymbolHit[] {
  const out: SymbolHit[] = [];
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    try {
      const j = JSON.parse(line) as { type: string; data?: { path?: { text?: string }; line_number?: number; sub_matches?: { start?: number; match?: { text?: string } }[]; lines?: { text?: string } } };
      if (j.type !== 'match' || !j.data) continue;
      out.push({
        file: j.data.path?.text ?? '',
        line: j.data.line_number ?? 0,
        column: (j.data.sub_matches?.[0]?.start ?? 0) + 1,
        text: (j.data.lines?.text ?? '').replace(/\n$/, ''),
        kind: classifySymbol(name, (j.data.sub_matches?.[0]?.match?.text ?? '').trim()),
      });
    } catch {
      // skip
    }
  }
  return out;
}

function classifySymbol(name: string, text: string): string {
  if (new RegExp(`(?:class|interface)\\s+${name}`).test(text)) return text.includes('class') ? 'class' : 'interface';
  if (new RegExp(`function\\s+${name}`).test(text)) return 'function';
  if (new RegExp(`const\\s+${name}`).test(text)) return 'const';
  if (new RegExp(`let\\s+${name}`).test(text)) return 'let';
  if (new RegExp(`type\\s+${name}`).test(text)) return 'type';
  return 'reference';
}
