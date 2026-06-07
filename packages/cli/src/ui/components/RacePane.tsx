/**
 * RacePane: side-by-side display of two model outputs.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';

export interface RacePaneProps {
  left: { provider: string; model: string; text: string };
  right: { provider: string; model: string; text: string };
  leftStreaming?: boolean;
  rightStreaming?: boolean;
  winner?: 'left' | 'right' | null;
}

export const RacePane: React.FC<RacePaneProps> = ({ left, right, leftStreaming, rightStreaming, winner }) => {
  const theme = getTheme('duet');
  return (
    <Box flexDirection="row" width="100%">
      <Box flexDirection="column" width="50%" borderStyle="round" borderColor={theme.palette.claude} paddingX={1}>
        <Box>
          <Text color={theme.palette.claude} bold>
            A · {left.provider}/{left.model.slice(0, 20)}
          </Text>
          {leftStreaming ? <Text color={theme.palette.textDim}> ▍</Text> : null}
          {winner === 'left' ? <Text color={theme.palette.success}> 🏆</Text> : null}
        </Box>
        <Box marginTop={1}>
          <Text wrap="wrap">{left.text}</Text>
        </Box>
      </Box>
      <Box flexDirection="column" width="50%" borderStyle="round" borderColor={theme.palette.gemini} paddingX={1}>
        <Box>
          <Text color={theme.palette.gemini} bold>
            B · {right.provider}/{right.model.slice(0, 20)}
          </Text>
          {rightStreaming ? <Text color={theme.palette.textDim}> ▍</Text> : null}
          {winner === 'right' ? <Text color={theme.palette.success}> 🏆</Text> : null}
        </Box>
        <Box marginTop={1}>
          <Text wrap="wrap">{right.text}</Text>
        </Box>
      </Box>
    </Box>
  );
};
