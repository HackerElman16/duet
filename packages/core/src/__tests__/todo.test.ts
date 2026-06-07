/**
 * Tests for the todo tool.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { todoWriteTool, todoReadTool, getTodos, resetTodos } from '../tools/todo.js';
import type { ToolContext } from '../tools/types.js';
import type { PermissionPolicy } from '../types.js';

const policy: PermissionPolicy = {
  default: 'allow',
  rules: [],
  trustedFolders: [],
  readOnly: false,
  sandbox: 'off',
};
const ctx: ToolContext = {
  cwd: process.cwd(),
  signal: new AbortController().signal,
  policy,
  ask: async () => true,
};

beforeEach(() => resetTodos());

describe('todo', () => {
  it('replaces the list', async () => {
    await todoWriteTool.execute(
      { todos: [{ content: 'task 1', status: 'in_progress', priority: 'high' }] },
      ctx,
    );
    expect(getTodos().length).toBe(1);
    await todoWriteTool.execute(
      { todos: [{ content: 'a', status: 'pending' }, { content: 'b', status: 'completed' }] },
      ctx,
    );
    expect(getTodos().length).toBe(2);
  });

  it('todo_read returns current', async () => {
    await todoWriteTool.execute({ todos: [{ content: 'x', status: 'pending' }] }, ctx);
    const r = await todoReadTool.execute({}, ctx) as { count: number };
    expect(r.count).toBe(1);
  });
});
