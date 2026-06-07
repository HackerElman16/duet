/**
 * MessageBubble: chat message with model badge, role, and content.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';
import { ModelBadge } from './ModelBadge.js';
import { MarkdownRenderer } from './MarkdownRenderer.js';

export interface MessageBubbleProps {
  role: 'user' | 'assistant' | 'system' | 'tool';
  provider?: 'anthropic' | 'gemini' | 'system' | 'tool' | 'judge' | 'unknown' | 'user';
  model?: string;
  text: string;
  thinking?: string;
  streaming?: boolean;
  timestamp?: number;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  role,
  provider,
  model,
  text,
  thinking,
  streaming,
  timestamp,
}) => {
  const theme = getTheme('duet');
  const badgeProvider = provider ?? (role === 'user' ? 'user' : role === 'system' ? 'system' : role === 'tool' ? 'tool' : 'unknown');
  return (
    <Box flexDirection="column" marginY={0} paddingX={1}>
      <Box>
        <ModelBadge provider={badgeProvider} model={model} />
        {streaming ? <Text color={theme.palette.textDim}> ▍</Text> : null}
        {timestamp ? <Text color={theme.palette.textDim}> · {new Date(timestamp).toLocaleTimeString()}</Text> : null}
      </Box>
      {thinking ? (
        <Box paddingLeft={2}>
          <Text color={theme.palette.thinking} italic>
            ∿ {thinking}
          </Text>
        </Box>
      ) : null}
      <Box paddingLeft={2} marginTop={0} flexDirection="column">
        {role === 'user' ? (
          <Text wrap="wrap">{text}</Text>
        ) : (
          <MarkdownRenderer text={text || (streaming ? '…' : '')} />
        )}
      </Box>
    </Box>
  );
};
