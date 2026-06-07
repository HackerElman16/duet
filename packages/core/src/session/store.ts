/**
 * Session store. Persists conversation history to ~/.duet/sessions/<id>/.
 * Supports listing, resuming, branching, and exporting to Markdown.
 */

import * as fs from 'node:fs/promises';
import * as fssync from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import type { ProviderMessage, SessionMetadata, AgentMode } from '../types.js';
import { logger } from '../logger/index.js';

export interface StoredSession {
  metadata: SessionMetadata;
  messages: ProviderMessage[];
}

export class SessionStore {
  private root: string;

  constructor(rootDir?: string) {
    this.root = rootDir ?? path.join(os.homedir(), '.duet', 'sessions');
  }

  async init(): Promise<void> {
    await fs.mkdir(this.root, { recursive: true });
  }

  pathFor(id: string): string {
    return path.join(this.root, id);
  }

  async save(s: StoredSession): Promise<void> {
    const dir = this.pathFor(s.metadata.id);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'meta.json'), JSON.stringify(s.metadata, null, 2), 'utf-8');
    await fs.writeFile(path.join(dir, 'messages.jsonl'), s.messages.map(messageToJsonl).join('\n'), 'utf-8');
  }

  async load(id: string): Promise<StoredSession | undefined> {
    const dir = this.pathFor(id);
    if (!fssync.existsSync(path.join(dir, 'meta.json'))) return undefined;
    const meta = JSON.parse(await fs.readFile(path.join(dir, 'meta.json'), 'utf-8')) as SessionMetadata;
    const raw = await fs.readFile(path.join(dir, 'messages.jsonl'), 'utf-8').catch(() => '');
    const messages: ProviderMessage[] = [];
    for (const line of raw.split('\n').filter(Boolean)) {
      try {
        const m = jsonlToMessage(line);
        if (m) messages.push(m);
      } catch (e) {
        logger.warn('Bad message line; skipping', { error: String(e) });
      }
    }
    return { metadata: meta, messages };
  }

  async list(): Promise<SessionMetadata[]> {
    await this.init();
    const entries = await fs.readdir(this.root);
    const out: SessionMetadata[] = [];
    for (const e of entries) {
      const metaPath = path.join(this.root, e, 'meta.json');
      if (!fssync.existsSync(metaPath)) continue;
      try {
        const m = JSON.parse(await fs.readFile(metaPath, 'utf-8')) as SessionMetadata;
        out.push(m);
      } catch {
        // skip
      }
    }
    return out.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async delete(id: string): Promise<boolean> {
    const dir = this.pathFor(id);
    if (!fssync.existsSync(dir)) return false;
    await fs.rm(dir, { recursive: true, force: true });
    return true;
  }

  async create(meta: Omit<SessionMetadata, 'id' | 'createdAt' | 'updatedAt'>): Promise<StoredSession> {
    const id = `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const now = Date.now();
    const metadata: SessionMetadata = { ...meta, id, createdAt: now, updatedAt: now };
    const session: StoredSession = { metadata, messages: [] };
    await this.save(session);
    return session;
  }

  /**
   * Branch: create a new session that shares the same history up to a point.
   */
  async branch(sourceId: string, branchPoint: number, title?: string): Promise<StoredSession> {
    const source = await this.load(sourceId);
    if (!source) throw new Error(`Source session not found: ${sourceId}`);
    const id = `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const now = Date.now();
    const metadata: SessionMetadata = {
      ...source.metadata,
      id,
      createdAt: now,
      updatedAt: now,
      title: title ?? `${source.metadata.title} (branch)`,
      parentId: source.metadata.id,
      branchPoint,
    };
    const messages = source.messages.slice(0, branchPoint);
    const session: StoredSession = { metadata, messages };
    await this.save(session);
    return session;
  }
}

function messageToJsonl(m: ProviderMessage): string {
  return JSON.stringify({ role: m.role, content: m.content });
}

function jsonlToMessage(line: string): ProviderMessage | null {
  const obj = JSON.parse(line) as { role: string; content: ProviderMessage['content'] };
  if (!obj.role || !Array.isArray(obj.content)) return null;
  return { role: obj.role as ProviderMessage['role'], content: obj.content };
}
