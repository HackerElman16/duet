/**
 * CodeBlock: highlighted code with language label and line numbers.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { highlight } from 'cli-highlight';
import { getTheme } from '../theme/index.js';

export interface CodeBlockProps {
  code: string;
  language?: string;
  showLineNumbers?: boolean;
  maxLines?: number;
}

export const CodeBlock: React.FC<CodeBlockProps> = ({ code, language, showLineNumbers = true, maxLines = 200 }) => {
  const theme = getTheme('duet');
  let highlighted: string;
  try {
    highlighted = highlight(code, { language: language ?? 'plaintext', theme: 'default' });
  } catch {
    highlighted = code;
  }
  const lines = highlighted.split('\n').slice(0, maxLines);
  return (
    <Box flexDirection="column" borderStyle="round" borderColor={theme.palette.borderMuted} paddingX={1} marginY={0}>
      {language ? (
        <Box>
          <Text color={theme.palette.textDim} dimColor>
            {language}
          </Text>
        </Box>
      ) : null}
      {lines.map((line, i) => (
        <Box key={i}>
          {showLineNumbers ? (
            <Text color={theme.palette.textDim}>{String(i + 1).padStart(3, ' ')} │ </Text>
          ) : null}
          <Text>{line}</Text>
        </Box>
      ))}
    </Box>
  );
};
