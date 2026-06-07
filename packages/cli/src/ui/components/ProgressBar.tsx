/**
 * ProgressBar: terminal progress bar.
 */

import React from 'react';
import { Text, Box } from 'ink';
import { getTheme } from '../theme/index.js';
import { clamp } from '@duet/core/utils/index.js';

export interface ProgressBarProps {
  value: number;
  max?: number;
  width?: number;
  showPercent?: boolean;
  color?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max = 100,
  width = 30,
  showPercent = true,
  color,
}) => {
  const theme = getTheme('duet');
  const pct = clamp(value / max, 0, 1);
  const filled = Math.round(pct * width);
  const empty = width - filled;
  const bar = '█'.repeat(filled) + '░'.repeat(empty);
  return (
    <Box>
      <Text color={color ?? theme.palette.brand}>{bar}</Text>
      {showPercent ? (
        <Text color={theme.palette.textMuted}>{` ${Math.round(pct * 100)}%`}</Text>
      ) : null}
    </Box>
  );
};
