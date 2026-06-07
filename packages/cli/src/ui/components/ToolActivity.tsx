/**
 * ToolActivity: animated spinner with activity description.
 */

import React from 'react';
import { Box, Text } from 'ink';
import Spinner from 'ink-spinner';
import { getTheme } from '../theme/index.js';

export interface ToolActivityProps {
  text: string;
  tool?: string;
  status?: 'running' | 'done' | 'error';
}

export const ToolActivity: React.FC<ToolActivityProps> = ({ text, tool, status = 'running' }) => {
  const theme = getTheme('duet');
  return (
    <Box>
      {status === 'running' ? (
        <Text color={theme.palette.tool}>
          <Spinner type="dots" />
        </Text>
      ) : status === 'done' ? (
        <Text color={theme.palette.success}>✓</Text>
      ) : (
        <Text color={theme.palette.error}>✗</Text>
      )}
      <Box marginLeft={1}>
        <Text color={theme.palette.textMuted} dimColor={status === 'done'}>
          {tool ? `[${tool}] ` : ''}
          {text}
        </Text>
      </Box>
    </Box>
  );
};
