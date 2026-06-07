/**
 * FilePicker: select a file from a list with fuzzy match.
 */

import React, { useState, useMemo } from 'react';
import { Box, Text, useInput } from 'ink';
import { getTheme } from '../theme/index.js';

export interface FilePickerProps {
  files: string[];
  onSelect: (file: string) => void;
  onCancel: () => void;
  title?: string;
}

function fuzzy(query: string, target: string): number {
  if (!query) return 1;
  const q = query.toLowerCase();
  const t = target.toLowerCase();
  if (t === q) return 1000;
  if (t.startsWith(q)) return 500 - (t.length - q.length);
  if (t.includes(q)) return 200;
  let qi = 0;
  let score = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) {
      qi++;
      score += 1;
    }
  }
  return qi === q.length ? score : 0;
}

export const FilePicker: React.FC<FilePickerProps> = ({ files, onSelect, onCancel, title = 'Select a file' }) => {
  const theme = getTheme('duet');
  const [query, setQuery] = useState('');
  const [idx, setIdx] = useState(0);

  const filtered = useMemo(() => {
    if (!query) return files;
    return files
      .map((f) => ({ f, s: fuzzy(query, f) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.f);
  }, [query, files]);

  useInput((input, key) => {
    if (key.escape) onCancel();
    else if (key.upArrow) setIdx((i) => Math.max(0, i - 1));
    else if (key.downArrow) setIdx((i) => Math.min(filtered.length - 1, i + 1));
    else if (key.return) {
      const f = filtered[idx];
      if (f) onSelect(f);
    } else if (key.backspace || key.delete) setQuery((q) => q.slice(0, -1));
    else if (input && !key.ctrl && !key.meta) setQuery((q) => q + input);
  });

  return (
    <Box flexDirection="column" borderStyle="round" borderColor={theme.palette.brand} paddingX={1}>
      <Box>
        <Text color={theme.palette.brand} bold>
          {title}
        </Text>
      </Box>
      <Box>
        <Text color={theme.palette.brandAccent}>› </Text>
        <Text>{query || <Text dimColor>type to search…</Text>}</Text>
      </Box>
      <Box flexDirection="column" marginTop={1}>
        {filtered.slice(0, 10).map((f, i) => (
          <Box key={f}>
            <Text color={i === idx ? theme.palette.brand : theme.palette.textMuted}>
              {i === idx ? '▶ ' : '  '}
              {f}
            </Text>
          </Box>
        ))}
        {filtered.length === 0 ? <Text dimColor>No files match.</Text> : null}
      </Box>
    </Box>
  );
};
