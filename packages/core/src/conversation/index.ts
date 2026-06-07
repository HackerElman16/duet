/**
 * Conversation: high-level session/grouping of related exchanges. Supports
 * sub-conversations (branches), summarization, and digest generation.
 */

import { AgentEvent, ProviderMessage } from '../types.js';

export interface ConversationTurn {
  id: string;
  parentId: string | null;
  role: 'user' | 'assistant' | 'system' | 'tool';
  text: string;
  timestamp: number;
  events: AgentEvent[];
  children: string[];
  metadata: Record<string, unknown>;
}

export interface ConversationSummary {
  turnCount: number;
  topics: string[];
  userIntents: string[];
  files: string[];
  tokenCount: number;
  durationMs: number;
}

export class Conversation {
  private turns = new Map<string, ConversationTurn>();
  private order: string[] = [];
  private rootId: string;
  private cwdValue: string;

  constructor(opts: { cwd: string; title?: string }) {
    this.cwdValue = opts.cwd;
    this.rootId = 'root';
    this.turns.set(this.rootId, {
      id: this.rootId,
      parentId: null,
      role: 'system',
      text: opts.title ?? 'Conversation',
      timestamp: Date.now(),
      events: [],
      children: [],
      metadata: {},
    });
    this.order.push(this.rootId);
  }

  get id(): string {
    return this.rootId;
  }

  get cwd(): string {
    return this.cwdValue;
  }

  addTurn(turn: Omit<ConversationTurn, 'id' | 'children' | 'metadata'> & Partial<Pick<ConversationTurn, 'id' | 'metadata'>>): string {
    const id = turn.id ?? `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const parent = turn.parentId ?? this.order[this.order.length - 1] ?? this.rootId;
    const record: ConversationTurn = {
      id,
      parentId: parent,
      role: turn.role,
      text: turn.text,
      timestamp: turn.timestamp,
      events: turn.events,
      children: [],
      metadata: turn.metadata ?? {},
    };
    this.turns.set(id, record);
    this.order.push(id);
    const p = this.turns.get(parent);
    if (p) p.children.push(id);
    return id;
  }

  get(id: string): ConversationTurn | undefined {
    return this.turns.get(id);
  }

  list(): ConversationTurn[] {
    return this.order.map((id) => this.turns.get(id)!).filter(Boolean);
  }

  path(id: string): ConversationTurn[] {
    const out: ConversationTurn[] = [];
    let current: ConversationTurn | undefined = this.turns.get(id);
    while (current) {
      out.unshift(current);
      current = current.parentId ? this.turns.get(current.parentId) : undefined;
    }
    return out;
  }

  branch(parentId: string): string {
    return this.addTurn({ parentId, role: 'user', text: '', timestamp: Date.now(), events: [] });
  }

  toMessages(): ProviderMessage[] {
    return this.list()
      .filter((t) => t.role !== 'tool' && t.id !== this.rootId)
      .map((t) => ({
        role: t.role === 'tool' ? 'user' : t.role,
        content: [{ type: 'text' as const, text: t.text }],
      }));
  }

  summarize(): ConversationSummary {
    const turns = this.list().filter((t) => t.id !== this.rootId);
    const userTurns = turns.filter((t) => t.role === 'user');
    const assistantTurns = turns.filter((t) => t.role === 'assistant');
    const tokenCount = turns.reduce((acc, t) => acc + Math.ceil(t.text.length / 4), 0);
    const first = turns[0];
    const last = turns[turns.length - 1];
    const durationMs = first && last ? last.timestamp - first.timestamp : 0;
    const fileRegex = /\b[\w./-]+\.(ts|tsx|js|jsx|json|md|py|rs|go|java|cpp|c|h|sh)\b/g;
    const fileSet = new Set<string>();
    for (const t of turns) {
      const m = t.text.match(fileRegex);
      if (m) for (const f of m) fileSet.add(f);
    }
    return {
      turnCount: turns.length,
      topics: extractTopics(turns.map((t) => t.text)),
      userIntents: userTurns.map((t) => t.text).slice(0, 5),
      files: Array.from(fileSet).slice(0, 50),
      tokenCount,
      durationMs,
    };
  }

  serialize(): string {
    return JSON.stringify(
      {
        rootId: this.rootId,
        cwd: this.cwd,
        turns: Array.from(this.turns.values()),
      },
      null,
      2,
    );
  }

  static deserialize(raw: string): Conversation {
    const data = JSON.parse(raw) as { rootId: string; cwd: string; turns: ConversationTurn[] };
    const c = new Conversation({ cwd: data.cwd });
    c.rootId = data.rootId;
    c.turns = new Map(data.turns.map((t) => [t.id, t]));
    c.order = data.turns.map((t) => t.id);
    return c;
  }
}

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'is', 'are', 'was', 'were', 'be', 'been',
  'to', 'of', 'in', 'on', 'for', 'with', 'as', 'at', 'by', 'this', 'that', 'these',
  'those', 'i', 'you', 'we', 'they', 'it', 'me', 'us', 'them', 'he', 'she',
]);

export function extractTopics(texts: string[]): string[] {
  const counts = new Map<string, number>();
  for (const text of texts) {
    const words = text.toLowerCase().match(/[a-z][a-z0-9_-]{2,}/g) ?? [];
    for (const w of words) {
      if (STOP_WORDS.has(w)) continue;
      counts.set(w, (counts.get(w) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([w]) => w);
}

export function buildDigest(summary: ConversationSummary): string {
  const lines: string[] = [];
  lines.push(`# Conversation digest`);
  lines.push('');
  lines.push(`- Turns: ${summary.turnCount}`);
  lines.push(`- Tokens: ~${summary.tokenCount}`);
  lines.push(`- Duration: ${Math.round(summary.durationMs / 1000)}s`);
  if (summary.topics.length) lines.push(`- Topics: ${summary.topics.join(', ')}`);
  if (summary.files.length) {
    lines.push('');
    lines.push('## Files touched');
    for (const f of summary.files) lines.push(`- ${f}`);
  }
  if (summary.userIntents.length) {
    lines.push('');
    lines.push('## User intents');
    for (const i of summary.userIntents) lines.push(`- ${i.slice(0, 200)}`);
  }
  return lines.join('\n');
}
