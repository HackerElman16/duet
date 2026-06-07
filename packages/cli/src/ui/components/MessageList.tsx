/**
 * MessageList: scrollable container of MessageBubbles.
 */

import React from 'react';
import { Box } from 'ink';
import { MessageBubble } from './MessageBubble.js';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  provider?: 'anthropic' | 'gemini' | 'system' | 'tool' | 'judge' | 'unknown' | 'user';
  model?: string;
  text: string;
  thinking?: string;
  streaming?: boolean;
  timestamp?: number;
}

export interface MessageListProps {
  messages: ChatMessage[];
  streamingId?: string;
}

export const MessageList: React.FC<MessageListProps> = ({ messages, streamingId }) => {
  return (
    <Box flexDirection="column" flexGrow={1} overflow="hidden">
      {messages.map((m) => (
        <MessageBubble
          key={m.id}
          role={m.role}
          provider={m.provider}
          model={m.model}
          text={m.text}
          thinking={m.thinking}
          streaming={m.streaming || m.id === streamingId}
          timestamp={m.timestamp}
        />
      ))}
    </Box>
  );
};
