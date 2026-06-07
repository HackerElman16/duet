/**
 * CheckpointList: list of saved checkpoints with timestamps and descriptions.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';
import type { CheckpointEntry } from '@duet/core/types.js';

export interface CheckpointListProps {
  checkpoints: CheckpointEntry[];
  currentId?: string;
}

export const CheckpointList: React.FC<CheckpointListProps> = ({ checkpoints, currentId }) => {
  const theme = getTheme('duet');
  if (checkpoints.length === 0) {
    return (
      <Box paddingX={1}>
        <Text color={theme.palette.textDim}>No checkpoints yet.</Text>
      </Box>
    );
  }
  return (
    <Box flexDirection="column" paddingX={1} borderStyle="round" borderColor={theme.palette.brand}>
      <Text color={theme.palette.brand} bold>
        Checkpoints
      </Text>
      {checkpoints.slice(-10).reverse().map((c) => (
        <Box key={c.id}>
          <Text color={c.id === currentId ? theme.palette.brand : theme.palette.textMuted}>
            {c.id === currentId ? '● ' : '○ '}
          </Text>
          <Text color={c.id === currentId ? theme.palette.text : theme.palette.textMuted}>
            {c.description.padEnd(30)}
          </Text>
          <Text color={theme.palette.textDim}>
            {' '}
            {new Date(c.createdAt).toLocaleString()}
          </Text>
        </Box>
      ))}
    </Box>
  );
};
