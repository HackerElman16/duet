/**
 * Modal: a centered overlay.
 */

import React from 'react';
import { Box, Text, useInput } from 'ink';
import { getTheme } from '../theme/index.js';

export interface ModalProps {
  title?: string;
  children: React.ReactNode;
  onClose: () => void;
  width?: number;
}

export const Modal: React.FC<ModalProps> = ({ title, children, onClose, width = 60 }) => {
  const theme = getTheme('duet');
  useInput((_input, key) => {
    if (key.escape || (key.ctrl && _input === 'w')) onClose();
  });
  return (
    <Box
      flexDirection="column"
      borderStyle="double"
      borderColor={theme.palette.accent}
      width={width}
      paddingX={1}
    >
      {title ? <Text bold>{title}</Text> : null}
      {title ? <Box marginBottom={1} /> : null}
      {children}
      <Box marginTop={1}>
        <Text dimColor>Press Esc to close</Text>
      </Box>
    </Box>
  );
};
