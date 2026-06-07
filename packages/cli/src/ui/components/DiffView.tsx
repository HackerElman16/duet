/**
 * DiffView: render a unified diff in git-style with add/remove colors and
 * [a]ccept/[r]eject/[e]dit hints.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';

export interface DiffViewProps {
  diff: string;
  filePath?: string;
  contextLines?: number;
}

function classifyLine(line: string): { kind: 'add' | 'remove' | 'context' | 'header'; text: string } {
  if (line.startsWith('+++') || line.startsWith('---')) return { kind: 'header', text: line };
  if (line.startsWith('+')) return { kind: 'add', text: line.slice(1) };
  if (line.startsWith('-')) return { kind: 'remove', text: line.slice(1) };
  if (line.startsWith('@@')) return { kind: 'header', text: line };
  return { kind: 'context', text: line.startsWith(' ') ? line.slice(1) : line };
}

export const DiffView: React.FC<DiffViewProps> = ({ diff, filePath, contextLines = 3 }) => {
  const theme = getTheme('duet');
  const lines = diff.split('\n');
  return (
    <Box flexDirection="column" borderStyle="round" borderColor={theme.palette.borderMuted} paddingX={1} marginY={1}>
      {filePath ? (
        <Box>
          <Text color={theme.palette.brand} bold>
            {filePath}
          </Text>
        </Box>
      ) : null}
      {lines.slice(0, 200).map((raw, i) => {
        const { kind, text } = classifyLine(raw);
        let color: string | undefined;
        let prefix = ' ';
        switch (kind) {
          case 'add':
            color = theme.palette.diffAdd;
            prefix = '+';
            break;
          case 'remove':
            color = theme.palette.diffRemove;
            prefix = '-';
            break;
          case 'header':
            color = theme.palette.textMuted;
            prefix = ' ';
            break;
          default:
            color = undefined;
            prefix = ' ';
        }
        return (
          <Text key={i} color={color}>
            {prefix} {text}
          </Text>
        );
      })}
      <Box marginTop={1}>
        <Text color={theme.palette.textDim}>
          [a]ccept · [r]eject · [e]dit
        </Text>
      </Box>
    </Box>
  );
};
