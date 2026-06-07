/**
 * KeybindHints: bottom-of-screen hints about available keybindings.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';
import type { DuetConfig } from '@duet/core/config/index.js';

export interface KeybindHintsProps {
  config: DuetConfig;
}

export const KeybindHints: React.FC<KeybindHintsProps> = ({ config }) => {
  const theme = getTheme('duet');
  const hints = config.keybindings.slice(0, 6);
  return (
    <Box paddingX={1} flexDirection="row" flexWrap="wrap">
      {hints.map((h) => (
        <Box key={h.action} marginRight={2}>
          <Text color={theme.palette.brand}>{h.key}</Text>
          <Text color={theme.palette.textDim}> {h.description ?? h.action}</Text>
        </Box>
      ))}
    </Box>
  );
};
