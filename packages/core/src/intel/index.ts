/**
 * AST-lite code intelligence: regex-based extraction of symbols, imports,
 * exports, and references from TypeScript and JavaScript files.
 *
 * This is intentionally a lightweight tokenizer — it does not build a real
 * AST, but it can power go-to-definition, find-references, and rename at
 * a basic level. For full accuracy, integrate the TypeScript compiler API.
 */

import * as fs from 'node:fs/promises';
import * as path from 'node:path';

export type SymbolKind = 'function' | 'class' | 'interface' | 'type' | 'const' | 'let' | 'var' | 'enum';

export interface Symbol {
  name: string;
  kind: SymbolKind;
  file: string;
  line: number;
  column: number;
  exported: boolean;
  signature?: string;
}

export interface ImportRecord {
  from: string;
  specifiers: { name: string; alias?: string }[];
  file: string;
  line: number;
}

export interface FileSymbols {
  file: string;
  symbols: Symbol[];
  imports: ImportRecord[];
  exports: Symbol[];
}

const SYMBOL_PATTERNS: { kind: SymbolKind; rx: RegExp; exported?: boolean }[] = [
  { kind: 'function', rx: /^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/ },
  { kind: 'class', rx: /^(?:export\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/ },
  { kind: 'interface', rx: /^(?:export\s+)?interface\s+([A-Za-z_$][\w$]*)/ },
  { kind: 'type', rx: /^(?:export\s+)?type\s+([A-Za-z_$][\w$]*)/ },
  { kind: 'enum', rx: /^(?:export\s+)?(?:const\s+)?enum\s+([A-Za-z_$][\w$]*)/ },
  { kind: 'const', rx: /^(?:export\s+)?const\s+([A-Za-z_$][\w$]*)/ },
  { kind: 'let', rx: /^(?:export\s+)?let\s+([A-Za-z_$][\w$]*)/ },
  { kind: 'var', rx: /^(?:export\s+)?var\s+([A-Za-z_$][\w$]*)/ },
];

export async function indexFile(file: string): Promise<FileSymbols> {
  const text = await fs.readFile(file, 'utf-8').catch(() => '');
  const lines = text.split(/\r?\n/);
  const symbols: Symbol[] = [];
  const imports: ImportRecord[] = [];
  const exports: Symbol[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    const lineNo = i + 1;

    // imports
    const importMatch = line.match(/^import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]/);
    if (importMatch) {
      const specifierRaw = importMatch[1] ?? '';
      const from = importMatch[2] ?? '';
      const specifiers = specifierRaw.split(',').map((s) => {
        const parts = s.trim().split(/\s+as\s+/);
        if (parts.length === 2) return { name: parts[0] ?? '', alias: parts[1] ?? '' };
        return { name: parts[0] ?? '' };
      });
      imports.push({ from, specifiers, file, line: lineNo });
      continue;
    }
    const importDefault = line.match(/^import\s+([A-Za-z_$][\w$]*)\s+from\s+['"]([^'"]+)['"]/);
    if (importDefault) {
      imports.push({ from: importDefault[2] ?? '', specifiers: [{ name: importDefault[1] ?? '' }], file, line: lineNo });
      continue;
    }

    // symbols
    for (const { kind, rx } of SYMBOL_PATTERNS) {
      const m = line.match(rx);
      if (m) {
        const name = m[1] ?? '';
        const exported = line.startsWith('export');
        const sym: Symbol = { name, kind, file, line: lineNo, column: (m.index ?? 0) + 1, exported };
        symbols.push(sym);
        if (exported) exports.push(sym);
        break;
      }
    }
  }
  return { file, symbols, imports, exports };
}

export async function indexProject(root: string, options?: { ignore?: RegExp[]; extensions?: string[] }): Promise<FileSymbols[]> {
  const ignore = options?.ignore ?? [/node_modules/, /dist/, /build/, /\.git\//];
  const exts = options?.extensions ?? ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];
  const out: FileSymbols[] = [];
  await walk(root, async (f) => {
    if (ignore.some((rx) => rx.test(f))) return;
    if (!exts.some((e) => f.endsWith(e))) return;
    out.push(await indexFile(f));
  });
  return out;
}

export function findDefinition(project: FileSymbols[], name: string): Symbol | undefined {
  for (const f of project) {
    for (const s of f.symbols) {
      if (s.name === name) return s;
    }
  }
  return undefined;
}

export function findReferences(project: FileSymbols[], name: string): { file: string; line: number; column: number }[] {
  const refs: { file: string; line: number; column: number }[] = [];
  const rx = new RegExp(`\\b${escapeRegex(name)}\\b`);
  for (const f of project) {
    const text = require('node:fs').readFileSync(f.file, 'utf-8') as string;
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i]!;
      let m: RegExpExecArray | null;
      const r = new RegExp(rx.source, 'g');
      while ((m = r.exec(line))) {
        refs.push({ file: f.file, line: i + 1, column: m.index + 1 });
      }
    }
  }
  return refs;
}

export function dependenciesOf(file: FileSymbols): string[] {
  return file.imports.map((i) => i.from);
}

export function dependentsOf(project: FileSymbols[], file: string): string[] {
  const target = path.relative(process.cwd(), file).replace(/\\/g, '/');
  return project.filter((f) => f.file !== file && f.imports.some((i) => i.from.includes(path.basename(target, path.extname(target))))).map((f) => f.file);
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function walk(dir: string, cb: (file: string) => Promise<void>): Promise<void> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (full.includes('node_modules') || full.includes('/.git/')) continue;
      await walk(full, cb);
    } else if (e.isFile()) {
      await cb(full);
    }
  }
}
