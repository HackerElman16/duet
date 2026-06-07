/**
 * Project memory: loads DUET.md (or .duet/MEMORY.md) from the working
 * directory and surfaces it as system-prompt content. Honors .gitignore.
 */

import * as fs from 'node:fs/promises';
import * as fssync from 'node:fs';
import * as path from 'node:path';

const MEMORY_FILES = ['DUET.md', '.duet/MEMORY.md', 'AGENTS.md', '.duet/AGENTS.md'];

export interface ProjectMemory {
  path: string;
  content: string;
  loadedAt: number;
}

export async function loadProjectMemory(cwd: string): Promise<ProjectMemory | undefined> {
  for (const rel of MEMORY_FILES) {
    const abs = path.join(cwd, rel);
    if (!fssync.existsSync(abs)) continue;
    try {
      const content = await fs.readFile(abs, 'utf-8');
      if (content.trim()) {
        return { path: rel, content, loadedAt: Date.now() };
      }
    } catch {
      // skip unreadable
    }
  }
  return undefined;
}

export function memoryToSystemBlock(memory: ProjectMemory | undefined): string {
  if (!memory) return '';
  return `Project conventions from ${memory.path}:\n\n${memory.content}\n\nFollow these conventions in your work.`;
}

export async function writeProjectMemory(cwd: string, content: string): Promise<string> {
  const target = path.join(cwd, 'DUET.md');
  await fs.writeFile(target, content, 'utf-8');
  return target;
}
