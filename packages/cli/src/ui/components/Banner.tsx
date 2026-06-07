/**
 * Banner: ASCII art logo with brand gradient + version + first-run hint.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';
import { hasColor } from '../theme/palette.js';

const DUET_LOGO = String.raw`
  ____  _   _ _____ _____
 |  _ \| | | |_   _|  __ \
 | | | | | | | | | | |  | |
 | |_| | |_| | | | | |  | |
 |____/ \___/  |_| |_|  |_|
`;

const DUET_LOGO_COMPACT = `Duet`;

export interface BannerProps {
  version: string;
  primaryModel: string;
  secondaryModel?: string;
  mode: string;
  showHint?: boolean;
  compact?: boolean;
}

export const Banner: React.FC<BannerProps> = ({ version, primaryModel, mode, showHint = true, compact = false }) => {
  const theme = getTheme('duet');
  const lines = compact ? [DUET_LOGO_COMPACT] : DUET_LOGO.split('\n');
  return (
    <Box flexDirection="column" marginBottom={1}>
      <Box>
        {lines.map((line, i) => (
          <Text key={i} color={hasColor() ? (i % 2 === 0 ? theme.palette.claude : theme.palette.gemini) : undefined}>
            {line}
          </Text>
        ))}
      </Box>
      <Box marginLeft={1}>
        <Text color={theme.palette.textMuted}>
          v{version} · {mode} · {primaryModel}
        </Text>
      </Box>
      {showHint ? (
        <Box marginLeft={1}>
          <Text color={theme.palette.textDim}>
            Type your message and press Enter. Ctrl+K for commands. Esc to cancel.
          </Text>
        </Box>
      ) : null}
    </Box>
  );
};
