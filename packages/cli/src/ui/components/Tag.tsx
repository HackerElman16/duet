/**
 * Tag: a small colored label.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';

export interface TagProps {
  text: string;
  color?: string;
  background?: boolean;
}

export const Tag: React.FC<TagProps> = ({ text, color, background = true }) => {
  const theme = getTheme('duet');
  const c = color ?? theme.palette.accent;
  return (
    <Box>
      {background ? (
        <Text backgroundColor={c} color="black">
          {' '}
          {text}
          {' '}
        </Text>
      ) : (
        <Text color={c}>{text}</Text>
      )}
    </Box>
  );
};

export const Tags: React.FC<{ tags: string[] }> = ({ tags }) => (
  <Box>
    {tags.map((t, i) => (
      <Box key={i} marginRight={1}>
        <Tag text={t} />
      </Box>
    ))}
  </Box>
);
