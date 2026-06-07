/**
 * Table: tabular display with column widths and alignment.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';

export interface TableColumn {
  key: string;
  header: string;
  width?: number;
  align?: 'left' | 'right' | 'center';
  dim?: boolean;
}

export interface TableProps {
  columns: TableColumn[];
  rows: Record<string, string>[];
  bordered?: boolean;
  maxRows?: number;
  highlight?: number;
}

export const Table: React.FC<TableProps> = ({ columns, rows, bordered = true, maxRows = 50, highlight = -1 }) => {
  const theme = getTheme('duet');
  const widths = columns.map((c) => c.width ?? Math.max(c.header.length, ...rows.map((r) => (r[c.key] ?? '').length)) + 2);
  const visible = rows.slice(0, maxRows);
  return (
    <Box flexDirection="column">
      {bordered ? <Text>{columns.reduce((acc, c, i) => acc + '─'.repeat(widths[i] ?? 0), '┌')}</Text> : null}
      <Box>
        {columns.map((c, i) => (
          <Box key={c.key} width={widths[i]}>
            <Text bold>{c.header}</Text>
          </Box>
        ))}
      </Box>
      {bordered ? <Text>{columns.reduce((acc, c, i) => acc + '─'.repeat(widths[i] ?? 0), '├')}</Text> : null}
      {visible.map((row, ri) => (
        <Box key={ri}>
          {columns.map((c, i) => (
            <Box key={c.key} width={widths[i]} justifyContent={c.align === 'right' ? 'flex-end' : 'flex-start'}>
              <Text color={ri === highlight ? theme.palette.accent : c.dim ? theme.palette.dim : undefined}>
                {row[c.key] ?? ''}
              </Text>
            </Box>
          ))}
        </Box>
      ))}
      {rows.length > maxRows ? <Text dimColor>…and {rows.length - maxRows} more</Text> : null}
    </Box>
  );
};
