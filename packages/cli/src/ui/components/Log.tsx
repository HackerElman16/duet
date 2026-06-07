/**
 * Log: a scrolling log view with filtering and color levels.
 */

import React, { useState, useEffect } from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';

export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

export interface LogEntry {
  ts: number;
  level: LogLevel;
  scope: string;
  message: string;
  meta?: Record<string, unknown>;
}

export interface LogProps {
  entries: LogEntry[];
  max?: number;
  minLevel?: LogLevel;
  filter?: string;
  showMeta?: boolean;
}

const LEVEL_ORDER: LogLevel[] = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'];

export const Log: React.FC<LogProps> = ({ entries, max = 100, minLevel = 'info', filter, showMeta = false }) => {
  const theme = getTheme('duet');
  const minLevelIdx = LEVEL_ORDER.indexOf(minLevel);
  const visible = entries
    .filter((e) => LEVEL_ORDER.indexOf(e.level) >= minLevelIdx)
    .filter((e) => !filter || e.scope.includes(filter) || e.message.includes(filter))
    .slice(-max);
  return (
    <Box flexDirection="column" borderStyle="single" borderColor={theme.palette.dim} paddingX={1}>
      {visible.map((e, i) => (
        <Box key={i}>
          <Text dimColor>{new Date(e.ts).toISOString().slice(11, 19)}</Text>
          <Text> </Text>
          <Text color={levelColor(e.level, theme)}>{e.level.toUpperCase().padEnd(5)}</Text>
          <Text> </Text>
          <Text dimColor>[{e.scope}]</Text>
          <Text> </Text>
          <Text>{e.message}</Text>
          {showMeta && e.meta ? <Text dimColor> {JSON.stringify(e.meta)}</Text> : null}
        </Box>
      ))}
      {visible.length === 0 ? <Text dimColor>no log entries</Text> : null}
    </Box>
  );
};

function levelColor(level: LogLevel, theme: ReturnType<typeof getTheme>): string {
  if (level === 'error' || level === 'fatal') return theme.palette.error;
  if (level === 'warn') return theme.palette.warning;
  if (level === 'info') return theme.palette.info;
  return theme.palette.dim;
}

export function useLogStream(entries: LogEntry[]): { add: (e: LogEntry) => void; clear: () => void } {
  const [state, setState] = useState(entries);
  return {
    add: (e) => setState((prev) => [...prev, e]),
    clear: () => setState([]),
  };
}
