/**
 * DiffHunk: render a single diff hunk with +/-/context coloring.
 */

import React from 'react';
import { Text, Box } from 'ink';
import { getTheme } from '../theme/index.js';

export interface DiffHunkProps {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  lines: string[];
}

export const DiffHunk: React.FC<DiffHunkProps> = ({ oldStart, oldLines, newStart, newLines, lines }) => {
  const theme = getTheme('duet');
  return (
    <Box flexDirection="column">
      <Text color={theme.palette.textMuted}>
        @@ -{oldStart},{oldLines} +{newStart},{newLines} @@
      </Text>
      {lines.map((line, i) => {
        const ch = line.charAt(0);
        const text = line.slice(1);
        if (ch === '+') return <Text key={i} color={theme.palette.diffAdd}>+{text}</Text>;
        if (ch === '-') return <Text key={i} color={theme.palette.diffRemove}>-{text}</Text>;
        if (ch === '\\') return <Text key={i} color={theme.palette.textDim}>{line}</Text>;
        return <Text key={i}>{ch === ' ' ? text : line}</Text>;
      })}
    </Box>
  );
};
