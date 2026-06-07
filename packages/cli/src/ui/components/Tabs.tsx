/**
 * Tabs: a tab bar.
 */

import React from 'react';
import { Box, Text, useInput } from 'ink';
import { getTheme } from '../theme/index.js';

export interface TabsProps {
  tabs: string[];
  active: number;
  onChange: (i: number) => void;
}

export const Tabs: React.FC<TabsProps> = ({ tabs, active, onChange }) => {
  const theme = getTheme('duet');
  useInput((_input, key) => {
    if (key.leftArrow) onChange(Math.max(0, active - 1));
    if (key.rightArrow) onChange(Math.min(tabs.length - 1, active + 1));
  });
  return (
    <Box>
      {tabs.map((t, i) => (
        <Box key={t} marginRight={2}>
          <Text color={i === active ? theme.palette.accent : theme.palette.dim} bold={i === active}>
            {i === active ? '● ' : '○ '}
            {t}
          </Text>
        </Box>
      ))}
    </Box>
  );
};
