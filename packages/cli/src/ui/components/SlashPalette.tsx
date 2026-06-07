/**
 * SlashPalette: command palette for /commands with fuzzy search.
 */

import React, { useState, useMemo } from 'react';
import { Box, Text, useInput } from 'ink';
import { getTheme } from '../theme/index.js';

export interface SlashCommand {
  name: string;
  description: string;
  category: string;
}

export interface SlashPaletteProps {
  commands: SlashCommand[];
  onSelect: (cmd: SlashCommand) => void;
  onCancel: () => void;
}

export const SlashPalette: React.FC<SlashPaletteProps> = ({ commands, onSelect, onCancel }) => {
  const theme = getTheme('duet');
  const [query, setQuery] = useState('');
  const [idx, setIdx] = useState(0);

  const filtered = useMemo(() => {
    if (!query) return commands;
    const q = query.toLowerCase();
    return commands.filter(
      (c) => c.name.toLowerCase().includes(q) || c.description.toLowerCase().includes(q),
    );
  }, [query, commands]);

  useInput((input, key) => {
    if (key.escape) onCancel();
    else if (key.upArrow) setIdx((i) => Math.max(0, i - 1));
    else if (key.downArrow) setIdx((i) => Math.min(filtered.length - 1, i + 1));
    else if (key.return) {
      const c = filtered[idx];
      if (c) onSelect(c);
    } else if (key.backspace || key.delete) setQuery((q) => q.slice(0, -1));
    else if (input && !key.ctrl && !key.meta) setQuery((q) => q + input);
  });

  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={theme.palette.brand}
      paddingX={1}
      marginY={1}
    >
      <Box>
        <Text color={theme.palette.brandAccent}>/ </Text>
        <Text>{query || <Text dimColor>Type to search…</Text>}</Text>
      </Box>
      <Box flexDirection="column" marginTop={1}>
        {filtered.slice(0, 10).map((c, i) => (
          <Box key={c.name}>
            <Text color={i === idx ? theme.palette.brand : theme.palette.textMuted}>
              {i === idx ? '▶ ' : '  '}
              {c.name.padEnd(20)}
            </Text>
            <Text color={i === idx ? theme.palette.text : theme.palette.textDim}>{c.description}</Text>
          </Box>
        ))}
        {filtered.length === 0 ? (
          <Text dimColor>No commands match.</Text>
        ) : null}
      </Box>
    </Box>
  );
};
