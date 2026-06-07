/**
 * StatusBar: bottom line showing mode, model(s), tokens, cost, context %, cwd.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';
import { formatBytes, formatUsd } from '@duet/core/utils/index.js';

export interface StatusBarProps {
  mode: string;
  primary: { provider: string; model: string };
  secondary?: { provider: string; model: string };
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  contextPercent: number;
  cwd: string;
  gitBranch?: string;
}

export const StatusBar: React.FC<StatusBarProps> = ({
  mode,
  primary,
  secondary,
  tokensIn,
  tokensOut,
  costUsd,
  contextPercent,
  cwd,
  gitBranch,
}) => {
  const theme = getTheme('duet');
  const ctxColor =
    contextPercent > 0.85
      ? theme.palette.error
      : contextPercent > 0.7
        ? theme.palette.warning
        : theme.palette.success;
  return (
    <Box borderStyle="single" borderColor={theme.palette.borderMuted} paddingX={1} justifyContent="space-between">
      <Box>
        <Text color={theme.palette.brand}>{mode}</Text>
        <Text color={theme.palette.textDim}> · </Text>
        <Text color={theme.palette.claude}>{primary.provider}/{primary.model.slice(0, 16)}</Text>
        {secondary ? (
          <>
            <Text color={theme.palette.textDim}> ↔ </Text>
            <Text color={theme.palette.gemini}>{secondary.provider}/{secondary.model.slice(0, 16)}</Text>
          </>
        ) : null}
      </Box>
      <Box>
        <Text color={theme.palette.textMuted}>
          ↑{tokensIn.toLocaleString()} ↓{tokensOut.toLocaleString()}
        </Text>
        <Text color={theme.palette.textDim}> · </Text>
        <Text color={theme.palette.success}>{formatUsd(costUsd)}</Text>
        <Text color={theme.palette.textDim}> · </Text>
        <Text color={ctxColor}>{Math.round(contextPercent * 100)}% ctx</Text>
        {gitBranch ? (
          <>
            <Text color={theme.palette.textDim}> · </Text>
            <Text color={theme.palette.textMuted}>⎇ {gitBranch}</Text>
          </>
        ) : null}
        <Text color={theme.palette.textDim}> · </Text>
        <Text color={theme.palette.textDim}>{cwd.length > 30 ? '…' + cwd.slice(-28) : cwd}</Text>
      </Box>
    </Box>
  );
};
