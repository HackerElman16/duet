/**
 * AutoComplete: a popup suggestion list that follows the input.
 */

import React, { useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { getTheme } from '../theme/index.js';

export interface AutoCompleteProps {
  options: string[];
  onSelect: (value: string) => void;
  onCancel: () => void;
  filter?: (q: string) => boolean;
  max?: number;
  placeholder?: string;
}

export const AutoComplete: React.FC<AutoCompleteProps> = ({ options, onSelect, onCancel, filter, max = 10, placeholder = 'type to filter…' }) => {
  const theme = getTheme('duet');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const filterFn = filter ?? ((q: string) => true);
  const visible = options.filter((o) => filterFn(o) && (!query || o.toLowerCase().includes(query.toLowerCase()))).slice(0, max);
  useInput((input, key) => {
    if (key.escape) return onCancel();
    if (key.return && visible[selected]) return onSelect(visible[selected]!);
    if (key.upArrow) return setSelected((s) => Math.max(0, s - 1));
    if (key.downArrow) return setSelected((s) => Math.min(visible.length - 1, s + 1));
    if (key.backspace) return setQuery((q) => q.slice(0, -1));
    if (input && !key.ctrl) return setQuery((q) => q + input);
  });
  return (
    <Box flexDirection="column" borderStyle="round" borderColor={theme.palette.accent} paddingX={1}>
      <Text dimColor>{placeholder}</Text>
      <Text color={theme.palette.accent}>{query || ' '}</Text>
      <Box flexDirection="column" marginTop={1}>
        {visible.map((opt, i) => (
          <Box key={opt}>
            <Text color={i === selected ? theme.palette.accent : undefined}>{i === selected ? '▶ ' : '  '}{opt}</Text>
          </Box>
        ))}
        {visible.length === 0 ? <Text dimColor>no matches</Text> : null}
      </Box>
    </Box>
  );
};
