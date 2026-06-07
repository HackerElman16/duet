/**
 * Tests for the slash command registry.
 */

import { describe, it, expect } from 'vitest';
import { commandRegistry } from '../commands/index.js';
import type { CommandContext } from '../commands/index.js';

const ctx: CommandContext = {
  orchestrator: {} as never,
  config: {} as never,
  cwd: process.cwd(),
  args: [],
  setMode: () => {},
  setModel: () => {},
  setTheme: () => {},
  showHelp: () => {},
  showStats: () => {},
  showSettings: () => {},
  showCheckpoints: () => {},
  clearMessages: () => {},
  quit: () => {},
  pushSystem: () => {},
  checkpoint: async () => {},
  undo: async () => {},
  redo: async () => {},
  togglePlan: () => {},
  diffCurrent: () => undefined,
  openPalette: () => {},
};

describe('commands', () => {
  it('registers all built-in commands', () => {
    const names = commandRegistry.list().map((c) => c.name);
    expect(names).toContain('/help');
    expect(names).toContain('/model');
    expect(names).toContain('/mode');
    expect(names).toContain('/plan');
    expect(names).toContain('/checkpoint');
    expect(names).toContain('/undo');
    expect(names).toContain('/redo');
    expect(names).toContain('/cost');
    expect(names).toContain('/tokens');
    expect(names).toContain('/stats');
    expect(names).toContain('/clear');
    expect(names).toContain('/resume');
    expect(names).toContain('/compare');
    expect(names).toContain('/mcp');
    expect(names).toContain('/theme');
    expect(names).toContain('/keys');
    expect(names).toContain('/init');
    expect(names).toContain('/quit');
  });

  it('/help triggers showHelp', () => {
    let called = false;
    commandRegistry.get('/help')!.execute({ ...ctx, showHelp: () => (called = true) });
    expect(called).toBe(true);
  });

  it('/clear triggers clearMessages', () => {
    let called = false;
    commandRegistry.get('/clear')!.execute({ ...ctx, clearMessages: () => (called = true) });
    expect(called).toBe(true);
  });

  it('/mode validates input', () => {
    const messages: string[] = [];
    const c = { ...ctx, pushSystem: (t: string) => messages.push(t) };
    commandRegistry.get('/mode')!.execute({ ...c, args: ['bogus'] });
    expect(messages[0]).toContain('Usage');
  });

  it('/mode sets valid mode', () => {
    let mode: string | null = null;
    const c = { ...ctx, setMode: (m: never) => (mode = m) };
    commandRegistry.get('/mode')!.execute({ ...c, args: ['race'] });
    expect(mode).toBe('race');
  });

  it('/model sets provider and model', () => {
    let provider: string | null = null;
    let model: string | null = null;
    const c = { ...ctx, setModel: (p: 'anthropic' | 'gemini', m: string) => { provider = p; model = m; } };
    commandRegistry.get('/model')!.execute({ ...c, args: ['anthropic', 'claude-opus-4-8'] });
    expect(provider).toBe('anthropic');
    expect(model).toBe('claude-opus-4-8');
  });

  it('/theme validates input', () => {
    const messages: string[] = [];
    const c = { ...ctx, pushSystem: (t: string) => messages.push(t) };
    commandRegistry.get('/theme')!.execute({ ...c, args: ['neon'] });
    expect(messages[0]).toContain('Usage');
  });
});
