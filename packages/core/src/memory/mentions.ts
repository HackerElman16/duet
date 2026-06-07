/**
 * @-mentions: parse @path tokens from a prompt, resolve to file content or
 * directory tree, return enriched prompt. Honors a max file size.
 */

import * as fs from 'node:fs/promises';
import * as fssync from 'node:fs';
import * as path from 'node:path';
import fg from 'fast-glob';

const MAX_FILE_BYTES = 64_000;
const MAX_TREE_ENTRIES = 200;

export interface MentionMatch {
  raw: string;
  target: string;
  resolved: string;
  kind: 'file' | 'dir' | 'missing' | 'url';
}

export async function parseMentions(prompt: string, cwd: string): Promise<{
  prompt: string;
  matches: MentionMatch[];
}> {
  const matches: MentionMatch[] = [];
  let resolved = prompt;

  const re = /@([^\s,;]+)/g;
  let match: RegExpExecArray | null;
  const replacements: { from: string; to: string }[] = [];

  while ((match = re.exec(prompt))) {
    const target = match[1]!;
    if (target.startsWith('http://') || target.startsWith('https://')) {
      matches.push({ raw: match[0], target, resolved: target, kind: 'url' });
      continue;
    }
    const abs = path.isAbsolute(target) ? target : path.resolve(cwd, target);
    if (!fssync.existsSync(abs)) {
      matches.push({ raw: match[0], target, resolved: '', kind: 'missing' });
      continue;
    }
    const stat = await fs.stat(abs);
    if (stat.isFile()) {
      if (stat.size > MAX_FILE_BYTES) {
        const head = (await fs.readFile(abs, 'utf-8')).slice(0, MAX_FILE_BYTES);
        replacements.push({
          from: match[0],
          to: `${match[0]}\n\`\`\`\n${head}\n[...truncated]\n\`\`\``,
        });
        matches.push({ raw: match[0], target, resolved: '<truncated>', kind: 'file' });
        continue;
      }
      const content = await fs.readFile(abs, 'utf-8');
      replacements.push({
        from: match[0],
        to: `${match[0]}\n\`\`\`\n${content}\n\`\`\``,
      });
      matches.push({ raw: match[0], target, resolved: content, kind: 'file' });
    } else if (stat.isDirectory()) {
      const files = await fg('**/*', {
        cwd: abs,
        onlyFiles: true,
        ignore: ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/build/**'],
      });
      const limited = files.slice(0, MAX_TREE_ENTRIES);
      const tree = limited.map((f) => `  ${f}`).join('\n');
      const suffix = files.length > limited.length ? `\n  ...and ${files.length - limited.length} more` : '';
      replacements.push({
        from: match[0],
        to: `${match[0]} (directory, ${files.length} files):\n${tree}${suffix}`,
      });
      matches.push({ raw: match[0], target, resolved: tree, kind: 'dir' });
    }
  }

  for (const r of replacements) {
    resolved = resolved.replace(r.from, r.to);
  }
  return { prompt: resolved, matches };
}
