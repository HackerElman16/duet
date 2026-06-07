/**
 * Filesystem watchers: lightweight file-system change notifications.
 * Wraps chokidar if available, otherwise a polling fallback.
 */

import { EventEmitter } from 'node:events';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

export type FsEvent = 'add' | 'change' | 'unlink' | 'addDir' | 'unlinkDir';

export interface WatcherOptions {
  cwd: string;
  ignore?: RegExp[];
  poll?: boolean;
  pollMs?: number;
}

export class FsWatcher extends EventEmitter {
  private opts: WatcherOptions;
  private timer: NodeJS.Timeout | null = null;
  private snapshot = new Map<string, { mtime: number; size: number; isDir: boolean }>();
  private stopped = false;

  constructor(opts: WatcherOptions) {
    super();
    this.opts = { pollMs: 1000, ...opts };
  }

  async start(): Promise<void> {
    await this.takeSnapshot();
    this.emit('ready');
    if (this.opts.poll !== false) {
      this.timer = setInterval(() => this.tick().catch(() => undefined), this.opts.pollMs);
    }
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
  }

  private async takeSnapshot(): Promise<void> {
    const files: [string, { mtime: number; size: number; isDir: boolean }][] = [];
    await walk(this.opts.cwd, async (full) => {
      if (this.opts.ignore?.some((rx) => rx.test(full))) return;
      try {
        const stat = await fs.stat(full);
        files.push([full, { mtime: stat.mtimeMs, size: stat.size, isDir: stat.isDirectory() }]);
      } catch {
        // ignore
      }
    });
    this.snapshot = new Map(files);
  }

  private async tick(): Promise<void> {
    if (this.stopped) return;
    const seen = new Set<string>();
    await walk(this.opts.cwd, async (full) => {
      if (this.opts.ignore?.some((rx) => rx.test(full))) return;
      seen.add(full);
      try {
        const stat = await fs.stat(full);
        const prev = this.snapshot.get(full);
        if (!prev) {
          this.emit(stat.isDirectory() ? 'addDir' : 'add', full);
        } else if (prev.mtime !== stat.mtimeMs || prev.size !== stat.size) {
          this.emit('change', full);
        }
        this.snapshot.set(full, { mtime: stat.mtimeMs, size: stat.size, isDir: stat.isDirectory() });
      } catch {
        if (this.snapshot.has(full)) {
          this.emit('unlink', full);
          this.snapshot.delete(full);
        }
      }
    });
    for (const k of this.snapshot.keys()) {
      if (!seen.has(k)) {
        this.emit('unlink', k);
        this.snapshot.delete(k);
      }
    }
  }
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
    if (e.name === 'node_modules' || e.name === '.git' || e.name === 'dist') continue;
    await cb(full);
    if (e.isDirectory()) await walk(full, cb);
  }
}
