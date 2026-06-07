/**
 * Toast: transient notification.
 */

import React, { useEffect, useState } from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';

export interface ToastProps {
  text: string;
  kind?: 'info' | 'success' | 'warning' | 'error';
  durationMs?: number;
  onDone?: () => void;
}

export const Toast: React.FC<ToastProps> = ({ text, kind = 'info', durationMs = 3000, onDone }) => {
  const theme = getTheme('duet');
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => {
      setVisible(false);
      onDone?.();
    }, durationMs);
    return () => clearTimeout(id);
  }, [durationMs, onDone]);
  if (!visible) return null;
  const color =
    kind === 'success'
      ? theme.palette.success
      : kind === 'warning'
        ? theme.palette.warning
        : kind === 'error'
          ? theme.palette.error
          : theme.palette.info;
  return (
    <Box borderStyle="round" borderColor={color} paddingX={1}>
      <Text color={color}>●</Text>
      <Box marginLeft={1}>
        <Text>{text}</Text>
      </Box>
    </Box>
  );
};
