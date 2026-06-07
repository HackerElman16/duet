/**
 * Tests for the session store (real on-disk).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { SessionStore } from '../session/store.js';
import { branchAt } from '../session/branch.js';

let tmp: string;
let store: SessionStore;

beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'duet-sess-'));
  store = new SessionStore(tmp);
  await store.init();
});

afterEach(async () => {
  await fs.rm(tmp, { recursive: true, force: true });
});

describe('SessionStore', () => {
  it('creates and loads a session', async () => {
    const s = await store.create({ title: 't', mode: 'solo', cwd: '/x', tags: [] });
    await store.save({
      ...s,
      messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
    });
    const loaded = await store.load(s.metadata.id);
    expect(loaded?.messages[0]!.content[0]!.type).toBe('text');
  });

  it('lists sessions sorted by updated', async () => {
    const a = await store.create({ title: 'a', mode: 'solo', cwd: '/x', tags: [] });
    const b = await store.create({ title: 'b', mode: 'solo', cwd: '/x', tags: [] });
    const list = await store.list();
    expect(list[0]!.id).toBe(b.metadata.id);
    expect(list[1]!.id).toBe(a.metadata.id);
  });

  it('deletes a session', async () => {
    const s = await store.create({ title: 't', mode: 'solo', cwd: '/x', tags: [] });
    expect(await store.delete(s.metadata.id)).toBe(true);
    expect(await store.load(s.metadata.id)).toBeUndefined();
  });

  it('branches from a session', async () => {
    const s = await store.create({ title: 't', mode: 'solo', cwd: '/x', tags: [] });
    await store.save({
      ...s,
      messages: [
        { role: 'user', content: [{ type: 'text', text: 'a' }] },
        { role: 'user', content: [{ type: 'text', text: 'b' }] },
        { role: 'user', content: [{ type: 'text', text: 'c' }] },
      ],
    });
    const id = await branchAt(store, s.metadata.id, 2, 'branched');
    const branched = await store.load(id);
    expect(branched?.messages.length).toBe(2);
    expect(branched?.metadata.title).toBe('branched');
    expect(branched?.metadata.parentId).toBe(s.metadata.id);
  });

  it('load returns undefined for missing', async () => {
    expect(await store.load('nope')).toBeUndefined();
  });
});
