/**
 * StatsView: token/cost/session dashboard.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';
import { formatUsd, formatNumber } from '@duet/core/utils/index.js';
import type { DailyStats } from '@duet/core/telemetry/index.js';

export interface StatsViewProps {
  totalTokens: { input: number; output: number };
  totalCost: number;
  messageCount: number;
  topModel?: string;
  daily: DailyStats[];
  byModel: Record<string, { costUsd: number; count: number; tokens: { input: number; output: number } }>;
}

export const StatsView: React.FC<StatsViewProps> = ({ totalTokens, totalCost, messageCount, topModel, daily, byModel }) => {
  const theme = getTheme('duet');
  return (
    <Box flexDirection="column" paddingX={1} borderStyle="round" borderColor={theme.palette.brand}>
      <Text color={theme.palette.brand} bold>
        Statistics
      </Text>
      <Box marginY={0}>
        <Text color={theme.palette.textMuted}>Total tokens: </Text>
        <Text>
          ↑{formatNumber(totalTokens.input)} ↓{formatNumber(totalTokens.output)}
        </Text>
      </Box>
      <Box>
        <Text color={theme.palette.textMuted}>Total cost: </Text>
        <Text color={theme.palette.success}>{formatUsd(totalCost)}</Text>
      </Box>
      <Box>
        <Text color={theme.palette.textMuted}>Messages: </Text>
        <Text>{messageCount}</Text>
      </Box>
      <Box>
        <Text color={theme.palette.textMuted}>Top model: </Text>
        <Text color={theme.palette.claude}>{topModel ?? '—'}</Text>
      </Box>
      <Box marginTop={1} flexDirection="column">
        <Text color={theme.palette.brandAccent}>By model</Text>
        {Object.entries(byModel).map(([k, v]) => (
          <Box key={k} marginLeft={2}>
            <Text color={theme.palette.text}>{k.padEnd(30)}</Text>
            <Text color={theme.palette.success}>{formatUsd(v.costUsd)}</Text>
            <Text color={theme.palette.textDim}> · {v.count} calls</Text>
          </Box>
        ))}
      </Box>
      {daily.length > 0 ? (
        <Box marginTop={1} flexDirection="column">
          <Text color={theme.palette.brandAccent}>Daily</Text>
          {daily.slice(-7).map((d) => (
            <Box key={d.date} marginLeft={2}>
              <Text color={theme.palette.textMuted}>{d.date} </Text>
              <Text color={theme.palette.text}>↑{d.tokensIn} ↓{d.tokensOut} </Text>
              <Text color={theme.palette.success}>{formatUsd(d.costUsd)}</Text>
            </Box>
          ))}
        </Box>
      ) : null}
    </Box>
  );
};
