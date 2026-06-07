/**
 * KeyHint: small inline key + action hint.
 */

import React from 'react';
import { Text } from 'ink';
import { getTheme } from '../theme/index.js';

export interface KeyHintProps {
  combo: string;
  label: string;
  active?: boolean;
}

export const KeyHint: React.FC<KeyHintProps> = ({ combo, label, active }) => {
  const theme = getTheme('duet');
  return (
    <>
      <Text color={active ? theme.palette.brand : theme.palette.border} bold>
        {combo}
      </Text>
      <Text color={theme.palette.textDim}> {label}</Text>
    </>
  );
};
