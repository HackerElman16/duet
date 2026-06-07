/**
 * Tests for the Conversation class.
 */

import { describe, it, expect } from 'vitest';
import { Conversation, buildDigest, extractTopics } from '../conversation/index.js';

describe('Conversation', () => {
  it('addTurn and path', () => {
    const c = new Conversation({ cwd: '/x' });
    c.addTurn({ role: 'user', text: 'hi', timestamp: 1, events: [], parentId: c.id });
    c.addTurn({ role: 'assistant', text: 'hello', timestamp: 2, events: [], parentId: c.id });
    const turns = c.list();
    expect(turns).toHaveLength(3);
    const path = c.path(turns[1]!.id);
    expect(path[0]!.id).toBe(c.id);
  });

  it('branch and serialize', () => {
    const c = new Conversation({ cwd: '/x' });
    c.addTurn({ role: 'user', text: 'a', timestamp: 1, events: [], parentId: c.id });
    const branchId = c.branch(c.id);
    c.addTurn({ role: 'user', text: 'b', timestamp: 2, events: [], parentId: branchId });
    const s = c.serialize();
    const d = Conversation.deserialize(s);
    expect(d.list()).toHaveLength(4);
  });

  it('toMessages', () => {
    const c = new Conversation({ cwd: '/x' });
    c.addTurn({ role: 'user', text: 'a', timestamp: 1, events: [], parentId: c.id });
    c.addTurn({ role: 'assistant', text: 'b', timestamp: 2, events: [], parentId: c.id });
    const m = c.toMessages();
    expect(m).toHaveLength(2);
  });

  it('summarize', () => {
    const c = new Conversation({ cwd: '/x' });
    c.addTurn({ role: 'user', text: 'fix the index.ts file', timestamp: 1, events: [], parentId: c.id });
    c.addTurn({ role: 'assistant', text: 'sure, here is the fix', timestamp: 2, events: [], parentId: c.id });
    const s = c.summarize();
    expect(s.turnCount).toBe(2);
    expect(s.files).toContain('index.ts');
  });

  it('buildDigest', () => {
    const c = new Conversation({ cwd: '/x' });
    c.addTurn({ role: 'user', text: 'a', timestamp: 1, events: [], parentId: c.id });
    const s = buildDigest(c.summarize());
    expect(s).toContain('digest');
  });

  it('extractTopics', () => {
    const t = extractTopics(['hello world hello', 'world again']);
    expect(t).toContain('hello');
  });
});
