/**
 * Card: a bordered container with title.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';

export interface CardProps {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  width?: number | string;
  color?: string;
  padding?: number;
}

export const Card: React.FC<CardProps> = ({ title, subtitle, children, width, color, padding = 1 }) => {
  const theme = getTheme('duet');
  const c = color ?? theme.palette.dim;
  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      borderColor={c}
      paddingX={padding}
      {...(width !== undefined ? { width } : {})}
    >
      {title ? <Text bold>{title}</Text> : null}
      {subtitle ? <Text dimColor>{subtitle}</Text> : null}
      {title || subtitle ? <Box marginBottom={1} /> : null}
      {children}
    </Box>
  );
};
