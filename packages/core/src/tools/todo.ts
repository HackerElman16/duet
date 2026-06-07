/**
 * Todo management tool. The agent uses this to track sub-tasks for complex
 * multi-step work. State lives in the orchestrator.
 */

import { z } from 'zod';
import { buildToolSpec, type RegisteredTool, type ToolContext } from './types.js';

export type TodoStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';

export interface TodoItem {
  id: string;
  content: string;
  status: TodoStatus;
  createdAt: number;
  updatedAt: number;
  priority: 'low' | 'medium' | 'high';
}

let todoStore: TodoItem[] = [];
let nextId = 1;

function newId(): string {
  return `todo_${nextId++}`;
}

export const todoWriteTool: RegisteredTool = {
  name: 'todo_write',
  description:
    'Update the todo list. Replaces the entire list. Use this to plan and track sub-tasks for complex work.',
  destructive: false,
  schema: z.object({
    todos: z
      .array(
        z.object({
          id: z.string().optional(),
          content: z.string(),
          status: z.enum(['pending', 'in_progress', 'completed', 'cancelled']).default('pending'),
          priority: z.enum(['low', 'medium', 'high']).optional().default('medium'),
        }),
      )
      .describe('Full list of todos (replaces existing)'),
  }),
  inputSchema: {},
  validate(args) {
    return this.schema.parse(args);
  },
  spec() {
    return buildToolSpec(this.name, this.description, this.schema);
  },
  formatResult(result) {
    const r = result as { count: number; active: number };
    return `Todo list updated: ${r.active} active, ${r.count - r.active} done`;
  },
  async execute(args) {
    const a = args as {
      todos: { id?: string; content: string; status: TodoStatus; priority?: 'low' | 'medium' | 'high' }[];
    };
    const now = Date.now();
    const next: TodoItem[] = a.todos.map((t) => {
      const existing = t.id ? todoStore.find((x) => x.id === t.id) : undefined;
      return {
        id: existing?.id ?? newId(),
        content: t.content,
        status: t.status,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        priority: t.priority ?? 'medium',
      };
    });
    todoStore = next;
    const active = next.filter((t) => t.status === 'in_progress' || t.status === 'pending').length;
    return { count: next.length, active, todos: next };
  },
};

export const todoReadTool: RegisteredTool = {
  name: 'todo_read',
  description: 'Read the current todo list.',
  destructive: false,
  schema: z.object({}).describe('No arguments'),
  inputSchema: {},
  validate(args) {
    return this.schema.parse(args);
  },
  spec() {
    return buildToolSpec(this.name, this.description, this.schema);
  },
  formatResult(result) {
    const r = result as { count: number };
    return `${r.count} todo(s)`;
  },
  async execute() {
    return { todos: todoStore.slice(), count: todoStore.length };
  },
};

export function getTodos(): TodoItem[] {
  return todoStore.slice();
}

export function resetTodos(): void {
  todoStore = [];
  nextId = 1;
}
