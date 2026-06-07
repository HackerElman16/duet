/**
 * HelpView: list of slash commands with descriptions.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';
import type { SlashCommand } from './SlashPalette.js';

export interface HelpViewProps {
  commands: SlashCommand[];
  onDismiss?: () => void;
}

export const HelpView: React.FC<HelpViewProps> = ({ commands }) => {
  const theme = getTheme('duet');
  const byCat = commands.reduce<Record<string, SlashCommand[]>>((acc, c) => {
    if (!acc[c.category]) acc[c.category] = [];
    acc[c.category]!.push(c);
    return acc;
  }, {});

  return (
    <Box flexDirection="column" paddingX={1} borderStyle="round" borderColor={theme.palette.brand}>
      <Text color={theme.palette.brand} bold>
        Duet — Commands
      </Text>
      {Object.entries(byCat).map(([cat, cmds]) => (
        <Box key={cat} flexDirection="column" marginY={0}>
          <Text color={theme.palette.brandAccent}>{cat}</Text>
          {cmds.map((c) => (
            <Box key={c.name} marginLeft={2}>
              <Text color={theme.palette.text}>{c.name.padEnd(18)}</Text>
              <Text color={theme.palette.textMuted}>{c.description}</Text>
            </Box>
          ))}
        </Box>
      ))}
      <Box marginTop={1}>
        <Text color={theme.palette.textDim}>
          Press Esc to close. Type / and use ↑/↓ to navigate the palette.
        </Text>
      </Box>
    </Box>
  );
};
