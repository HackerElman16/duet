/**
 * Gauge: a circular percentage display.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';

const FULL = '█';
const EMPTY = '░';

export interface GaugeProps {
  value: number;
  max?: number;
  width?: number;
  label?: string;
  color?: string;
  showPercent?: boolean;
  thresholds?: number[];
}

export const Gauge: React.FC<GaugeProps> = ({ value, max = 100, width = 30, label, color, showPercent = true, thresholds }) => {
  const theme = getTheme('duet');
  const pct = Math.min(1, value / max);
  const filled = Math.round(pct * width);
  const t = thresholds ?? [0.5, 0.75, 0.9];
  const c = color ?? (pct > t[2]! ? theme.palette.error : pct > t[1]! ? theme.palette.warning : pct > t[0]! ? theme.palette.info : theme.palette.success);
  return (
    <Box flexDirection="column">
      {label ? <Text>{label}</Text> : null}
      <Box>
        <Text color={c}>{FULL.repeat(filled)}</Text>
        <Text dimColor>{EMPTY.repeat(width - filled)}</Text>
        {showPercent ? <Text> {Math.round(pct * 100)}%</Text> : null}
      </Box>
    </Box>
  );
};
