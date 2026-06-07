/**
 * Spinner: simple animated dots with custom messages.
 */

import React, { useEffect, useState } from 'react';
import { Text, Box } from 'ink';
import { getTheme } from '../theme/index.js';

const FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

export interface SpinnerProps {
  label?: string;
  color?: string;
  fps?: number;
}

export const Spinner: React.FC<SpinnerProps> = ({ label, color, fps = 10 }) => {
  const theme = getTheme('duet');
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setFrame((f) => (f + 1) % FRAMES.length), 1000 / fps);
    return () => clearInterval(id);
  }, [fps]);
  return (
    <Box>
      <Text color={color ?? theme.palette.tool}>{FRAMES[frame]}</Text>
      {label ? <Text color={theme.palette.textMuted}>{` ${label}`}</Text> : null}
    </Box>
  );
};
