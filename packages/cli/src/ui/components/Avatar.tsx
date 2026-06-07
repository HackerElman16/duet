/**
 * Avatar: a small circular avatar with initials.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';

export interface AvatarProps {
  name: string;
  size?: number;
  color?: string;
}

export const Avatar: React.FC<AvatarProps> = ({ name, size = 2, color }) => {
  const theme = getTheme('duet');
  const c = color ?? theme.palette.accent;
  const initials = name
    .split(/[\s_-]+/)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .slice(0, size)
    .join('');
  return (
    <Box borderStyle="round" borderColor={c} paddingX={1}>
      <Text color={c}>{initials}</Text>
    </Box>
  );
};
