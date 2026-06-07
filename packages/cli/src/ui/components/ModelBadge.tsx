/**
 * ModelBadge: small chip showing which model is "speaking" with brand color.
 */

import React from 'react';
import { Text } from 'ink';
import { getTheme } from '../theme/index.js';

export interface ModelBadgeProps {
  provider: 'anthropic' | 'gemini' | 'user' | 'system' | 'tool' | 'judge' | 'unknown';
  model?: string;
}

export const ModelBadge: React.FC<ModelBadgeProps> = ({ provider, model }) => {
  const theme = getTheme('duet');
  let color: string = theme.palette.textMuted;
  let label: string = provider;

  switch (provider) {
    case 'anthropic':
      color = theme.palette.claude;
      label = '◆ Claude';
      break;
    case 'gemini':
      color = theme.palette.gemini;
      label = '◆ Gemini';
      break;
    case 'user':
      color = theme.palette.user;
      label = '◇ You';
      break;
    case 'system':
      color = theme.palette.system;
      label = '◇ System';
      break;
    case 'tool':
      color = theme.palette.tool;
      label = '⚙ Tool';
      break;
    case 'judge':
      color = theme.palette.brandAccent;
      label = '⚖ Judge';
      break;
    default:
      label = '· ?';
  }
  return (
    <Text color={color} bold>
      {label}
      {model ? <Text color={theme.palette.textDim}>{` · ${model}`}</Text> : null}
    </Text>
  );
};
