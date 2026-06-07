/**
 * ConfirmDialog: yes/no prompt.
 */

import React from 'react';
import { Box, Text, useInput } from 'ink';
import { getTheme } from '../theme/index.js';

export interface ConfirmDialogProps {
  question: string;
  defaultYes?: boolean;
  onAnswer: (yes: boolean) => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ question, defaultYes = true, onAnswer }) => {
  const theme = getTheme('duet');
  useInput((input, key) => {
    if (key.return) onAnswer(defaultYes);
    else if (input === 'y' || input === 'Y') onAnswer(true);
    else if (input === 'n' || input === 'N') onAnswer(false);
  });
  return (
    <Box borderStyle="round" borderColor={theme.palette.warning} paddingX={1}>
      <Text color={theme.palette.warning}>⚠ </Text>
      <Text>{question}</Text>
      <Text color={theme.palette.textDim}> [Y/n]</Text>
    </Box>
  );
};
