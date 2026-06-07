/**
 * Checkpoints: snapshot files before changes, allow undo/redo, persist
 * checkpoint history. Backed by ~/.duet/checkpoints/<id>/.
 */

import * as fs from 'node:fs/promises';
import * as fssync from 'node:fs';
import * as path from 'node:path';
import { CheckpointEntry } from '../types.js';
import { DuetError } from '../errors/index.js';
import { logger } from '../logger/index.js';

export interface CheckpointCreate {
  description: string;
  messageIndex: number;
  filePaths: string[];
  readFile: (p: string) => Promise<string | null>;
}

export class CheckpointStore {
  private root: string;
  private entries: CheckpointEntry[] = [];
  private cursor = -1; // current position in history; -1 = before everything

  constructor(rootDir: string) {
    this.root = path.join(rootDir, 'checkpoints');
  }

  async init(): Promise<void> {
    await fs.mkdir(this.root, { recursive: true });
    // Load existing entries
    const subdirs = await fs.readdir(this.root).catch(() => []);
    for (const d of subdirs) {
      const metaPath = path.join(this.root, d, 'meta.json');
      const raw = await fs.readFile(metaPath, 'utf-8').catch(() => null);
      if (!raw) continue;
      try {
        const e = JSON.parse(raw) as CheckpointEntry;
        this.entries.push(e);
      } catch {
        // skip corrupt entry
      }
    }
    this.entries.sort((a, b) => a.createdAt - b.createdAt);
    this.cursor = this.entries.length - 1;
  }

  list(): CheckpointEntry[] {
    return this.entries.slice();
  }

  current(): CheckpointEntry | undefined {
    return this.entries[this.cursor];
  }

  async create(input: CheckpointCreate): Promise<CheckpointEntry> {
    const id = `cp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const dir = path.join(this.root, id);
    await fs.mkdir(dir, { recursive: true });
    const files: Record<string, string> = {};
    for (const p of input.filePaths) {
      const content = await input.readFile(p);
      if (content === null) continue;
      files[p] = content;
      // Also write to disk for durability
      const safeName = p.replace(/[\\/]/g, '__');
      await fs.writeFile(path.join(dir, safeName), content, 'utf-8');
    }
    const entry: CheckpointEntry = {
      id,
      createdAt: Date.now(),
      description: input.description,
      files,
      messageIndex: input.messageIndex,
    };
    await fs.writeFile(path.join(dir, 'meta.json'), JSON.stringify(entry), 'utf-8');
    // Truncate history after cursor (any redo branch is lost)
    if (this.cursor < this.entries.length - 1) {
      const dropped = this.entries.slice(this.cursor + 1);
      this.entries = this.entries.slice(0, this.cursor + 1);
      for (const d of dropped) {
        await fs.rm(path.join(this.root, d.id), { recursive: true, force: true }).catch(() => {});
      }
    }
    this.entries.push(entry);
    this.cursor = this.entries.length - 1;
    return entry;
  }

  async undo(): Promise<CheckpointEntry | undefined> {
    if (this.cursor <= 0) return undefined;
    const target = this.entries[this.cursor - 1]!;
    await this.restoreEntry(target);
    this.cursor -= 1;
    return target;
  }

  async redo(): Promise<CheckpointEntry | undefined> {
    if (this.cursor >= this.entries.length - 1) return undefined;
    const target = this.entries[this.cursor + 1]!;
    await this.restoreEntry(target);
    this.cursor += 1;
    return target;
  }

  async restore(id: string): Promise<void> {
    const idx = this.entries.findIndex((e) => e.id === id);
    if (idx === -1) throw new DuetError({ code: 'CHECKPOINT_FAILED', message: `Checkpoint not found: ${id}` });
    await this.restoreEntry(this.entries[idx]!);
    this.cursor = idx;
  }

  private async restoreEntry(entry: CheckpointEntry): Promise<void> {
    for (const [p, content] of Object.entries(entry.files)) {
      await fs.mkdir(path.dirname(p), { recursive: true });
      await fs.writeFile(p, content, 'utf-8');
    }
  }

  async prune(maxEntries = 50): Promise<number> {
    if (this.entries.length <= maxEntries) return 0;
    const drop = this.entries.length - maxEntries;
    const removed = this.entries.splice(0, drop);
    for (const e of removed) {
      await fs.rm(path.join(this.root, e.id), { recursive: true, force: true }).catch(() => {});
    }
    this.cursor = Math.max(0, this.cursor - drop);
    return drop;
  }

  describe(): string {
    if (this.entries.length === 0) return 'No checkpoints';
    const cur = this.entries[this.cursor];
    return `${this.entries.length} checkpoint(s); current: ${cur?.description ?? 'none'}`;
  }
}

export function quickSnapshot(filePaths: string[]): Map<string, string> {
  const snap = new Map<string, string>();
  for (const p of filePaths) {
    try {
      if (fssync.existsSync(p)) {
        snap.set(p, fssync.readFileSync(p, 'utf-8'));
      } else {
        snap.set(p, '');
      }
    } catch (e) {
      logger.warn('snapshot read failed', { path: p, error: String(e) });
    }
  }
  return snap;
}

export function restoreSnapshot(snap: Map<string, string>): void {
  for (const [p, content] of snap) {
    try {
      fssync.writeFileSync(p, content, 'utf-8');
    } catch (e) {
      logger.warn('snapshot restore failed', { path: p, error: String(e) });
    }
  }
}
