/**
 * SettingsView: read-only view of current configuration.
 */

import React from 'react';
import { Box, Text } from 'ink';
import { getTheme } from '../theme/index.js';
import type { DuetConfig } from '@duet/core/config/index.js';

export interface SettingsViewProps {
  config: DuetConfig;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ config }) => {
  const theme = getTheme('duet');
  const rows: [string, string][] = [
    ['Default provider', config.defaultProvider],
    ['Default model', config.defaultModel],
    ['Mode', config.mode],
    ['Theme', config.theme],
    ['Read-only', String(config.permissions.readOnly)],
    ['Sandbox', config.permissions.sandbox],
    ['Default permission', config.permissions.default],
    ['MCP servers', String(config.mcp.servers.length)],
    ['Custom commands', String(config.customCommands.length)],
    ['Max tokens', config.budget.maxTokens?.toString() ?? '—'],
    ['Max cost USD', config.budget.maxCostUsd?.toString() ?? '—'],
  ];
  return (
    <Box flexDirection="column" paddingX={1} borderStyle="round" borderColor={theme.palette.brand}>
      <Text color={theme.palette.brand} bold>
        Settings
      </Text>
      {rows.map(([k, v]) => (
        <Box key={k}>
          <Text color={theme.palette.textMuted}>{k.padEnd(20)} </Text>
          <Text color={theme.palette.text}>{v}</Text>
        </Box>
      ))}
    </Box>
  );
};
