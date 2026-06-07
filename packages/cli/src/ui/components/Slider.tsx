/**
 * Slider: a numeric slider input.
 */

import React, { useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { getTheme } from '../theme/index.js';

export interface SliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  label?: string;
  format?: (v: number) => string;
}

export const Slider: React.FC<SliderProps> = ({ value, min, max, step = 1, onChange, label, format }) => {
  const theme = getTheme('duet');
  const [editing, setEditing] = useState(false);
  useInput((input, key) => {
    if (key.return) setEditing((e) => !e);
    if (!editing) {
      if (key.leftArrow) onChange(Math.max(min, value - step));
      if (key.rightArrow) onChange(Math.min(max, value + step));
    }
  });
  const pct = (value - min) / (max - min || 1);
  const filled = Math.round(pct * 30);
  return (
    <Box flexDirection="column">
      {label ? <Text>{label}: {format ? format(value) : value}</Text> : null}
      <Box>
        <Text color={theme.palette.accent}>{'█'.repeat(filled)}</Text>
        <Text dimColor>{'░'.repeat(30 - filled)}</Text>
      </Box>
    </Box>
  );
};
