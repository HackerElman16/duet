/**
 * useSlashCommand: detect and execute slash commands.
 */

import { useState, useCallback, useMemo } from 'react';
import { commandRegistry, type SlashCommand } from '../../commands/index.js';

export interface UseSlashCommandReturn {
  isCommand: (text: string) => boolean;
  parse: (text: string) => { name: string; args: string[]; command?: SlashCommand } | null;
  matches: (prefix: string) => SlashCommand[];
  execute: (text: string, ctx: unknown) => Promise<boolean>;
}

export function useSlashCommand(): UseSlashCommandReturn {
  const isCommand = useCallback((text: string) => text.startsWith('/'), []);

  const parse = useCallback((text: string) => {
    if (!text.startsWith('/')) return null;
    const parts = text.split(/\s+/);
    const name = parts[0]!;
    const args = parts.slice(1);
    const command = commandRegistry.get(name);
    return { name, args, ...(command ? { command } : {}) };
  }, []);

  const matches = useCallback((prefix: string) => {
    return commandRegistry.list().filter((c) => c.name.startsWith(prefix));
  }, []);

  const execute = useCallback(
    async (text: string, ctx: unknown) => {
      const parsed = parse(text);
      if (!parsed || !parsed.command) return false;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const merged = { ...(ctx as any), args: parsed.args };
      await parsed.command.execute(merged);
      return true;
    },
    [parse],
  );

  return useMemo(() => ({ isCommand, parse, matches, execute }), [isCommand, parse, matches, execute]);
}
