/**
 * Heatmap: a 2D grid visualization with color-coded cells.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';

export interface HeatmapProps {
  rows: number[][];
  rowLabels?: string[];
  colLabels?: string[];
  showValues?: boolean;
  colorScale?: (v: number) => string;
  invert?: boolean;
}

export const Heatmap: React.FC<HeatmapProps> = ({ rows, rowLabels, colLabels, showValues = true, colorScale, invert = false }) => {
  const theme = getTheme('duet');
  if (rows.length === 0) return <Text dimColor>no data</Text>;
  const flat = rows.flat();
  const min = Math.min(...flat);
  const max = Math.max(...flat);
  const range = max - min || 1;
  const defaultColor = (v: number) => {
    const norm = invert ? 1 - (v - min) / range : (v - min) / range;
    if (norm < 0.2) return theme.palette.info;
    if (norm < 0.4) return theme.palette.success;
    if (norm < 0.6) return theme.palette.warning;
    if (norm < 0.8) return theme.palette.error;
    return theme.palette.accent;
  };
  const cs = colorScale ?? defaultColor;
  return (
    <Box flexDirection="column">
      {colLabels ? (
        <Box>
          <Text> </Text>
          {colLabels.map((c, i) => (
            <Box key={i} width={6}>
              <Text dimColor>{c.slice(0, 5)}</Text>
            </Box>
          ))}
        </Box>
      ) : null}
      {rows.map((row, ri) => (
        <Box key={ri}>
          {rowLabels ? (
            <Box width={12}>
              <Text>{rowLabels[ri]?.slice(0, 10)}</Text>
            </Box>
          ) : null}
          {row.map((v, ci) => (
            <Box key={ci} width={6}>
              <Text color={cs(v)}>{showValues ? v.toFixed(0).padStart(4) : ' ██ '}</Text>
            </Box>
          ))}
        </Box>
      ))}
    </Box>
  );
};
