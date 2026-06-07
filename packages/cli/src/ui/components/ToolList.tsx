/**
 * ToolList: list of registered tools with descriptions and risk levels.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';
import type { RegisteredTool } from '@duet/core/tools/types.js';

export interface ToolListProps {
  tools: RegisteredTool[];
  groupBy?: 'category' | 'risk' | 'none';
}

export const ToolList: React.FC<ToolListProps> = ({ tools, groupBy = 'none' }) => {
  const theme = getTheme('duet');
  const grouped: Record<string, RegisteredTool[]> = {};
  if (groupBy === 'category') {
    // Heuristic: prefix-based category
    for (const t of tools) {
      const cat = t.name.split('_')[0] ?? 'other';
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat]!.push(t);
    }
  } else {
    grouped.all = tools;
  }
  return (
    <Box flexDirection="column" paddingX={1} borderStyle="round" borderColor={theme.palette.brand}>
      <Text color={theme.palette.brand} bold>
        Tools
      </Text>
      {Object.entries(grouped).map(([cat, ts]) => (
        <Box key={cat} flexDirection="column" marginY={0}>
          {cat !== 'all' ? <Text color={theme.palette.brandAccent}>{cat}</Text> : null}
          {ts.map((t) => (
            <Box key={t.name} marginLeft={2}>
              <Text color={t.destructive ? theme.palette.warning : theme.palette.text}>
                {t.destructive ? '⚠ ' : '· '}
                {t.name.padEnd(20)}
              </Text>
              <Text color={theme.palette.textMuted}>{t.description}</Text>
            </Box>
          ))}
        </Box>
      ))}
    </Box>
  );
};
