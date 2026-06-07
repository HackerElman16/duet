/**
 * InputBox: multi-line text input with history and @-mention autocomplete.
 */

import React, { useState, useEffect, useRef } from 'react';
import { Box, Text, useInput } from 'ink';
import TextInput from 'ink-text-input';
import { getTheme } from '../theme/index.js';

export interface InputBoxProps {
  value: string;
  onChange: (v: string) => void;
  onSubmit: (v: string) => void;
  placeholder?: string;
  history?: string[];
  disabled?: boolean;
}

export const InputBox: React.FC<InputBoxProps> = ({
  value,
  onChange,
  onSubmit,
  placeholder,
  history = [],
  disabled,
}) => {
  const theme = getTheme('duet');
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const draftRef = useRef<string>('');

  useInput(
    (input, key) => {
      if (disabled) return;
      if (key.upArrow) {
        if (history.length === 0) return;
        if (historyIdx === -1) draftRef.current = value;
        const next = historyIdx === -1 ? history.length - 1 : Math.max(0, historyIdx - 1);
        setHistoryIdx(next);
        onChange(history[next] ?? '');
      } else if (key.downArrow) {
        if (historyIdx === -1) return;
        const next = historyIdx + 1;
        if (next >= history.length) {
          setHistoryIdx(-1);
          onChange(draftRef.current);
        } else {
          setHistoryIdx(next);
          onChange(history[next] ?? '');
        }
      } else if (key.return && key.shift) {
        onChange(value + '\n');
      }
    },
    { isActive: !disabled },
  );

  if (disabled) {
    return (
      <Box borderStyle="single" borderColor={theme.palette.borderMuted} paddingX={1}>
        <Text dimColor>Working... (Esc to cancel)</Text>
      </Box>
    );
  }

  return (
    <Box borderStyle="round" borderColor={theme.palette.brand} paddingX={1} flexDirection="column">
      <Box>
        <Text color={theme.palette.brandAccent}>{'❯ '}</Text>
        <TextInput
          value={value}
          onChange={onChange}
          onSubmit={(v) => {
            if (v.trim()) onSubmit(v);
            setHistoryIdx(-1);
          }}
          placeholder={placeholder ?? 'Send a message…'}
        />
      </Box>
      {value.includes('@') ? (
        <Box>
          <Text dimColor>
            ↑/↓ history · Shift+Enter newline · @ to mention a file
          </Text>
        </Box>
      ) : null}
    </Box>
  );
};
