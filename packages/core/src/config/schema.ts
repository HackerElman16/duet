/**
 * Config schema: typed with zod, defaults provided separately.
 */

import { z } from 'zod';

export const ThemeNameSchema = z.enum(['duet', 'dark', 'light', 'high-contrast']);

export const KeyBindingSchema = z.object({
  action: z.string(),
  key: z.string(),
  description: z.string().optional(),
});

export const ConfigSchema = z.object({
  $schema: z.string().optional(),

  defaultProvider: z.enum(['anthropic', 'gemini']).default('anthropic'),
  defaultModel: z.string().default('claude-sonnet-4-6'),

  providers: z
    .object({
      anthropic: z
        .object({
          apiKey: z.string().optional(),
          baseUrl: z.string().optional(),
        })
        .default({}),
      gemini: z
        .object({
          apiKey: z.string().optional(),
          baseUrl: z.string().optional(),
        })
        .default({}),
    })
    .default({}),

  mode: z
    .enum(['solo', 'duet', 'race', 'relay', 'council', 'debate'])
    .default('solo'),

  primary: z
    .object({ provider: z.string(), model: z.string() })
    .optional(),
  secondary: z
    .object({ provider: z.string(), model: z.string() })
    .optional(),
  judge: z
    .object({ provider: z.string(), model: z.string() })
    .optional(),

  theme: ThemeNameSchema.default('duet'),

  permissions: z
    .object({
      default: z.enum(['allow', 'ask', 'deny']).default('ask'),
      rules: z
        .array(
          z.union([
            z.object({ action: z.literal('allow'), tools: z.array(z.string()), paths: z.array(z.string()).optional() }),
            z.object({ action: z.literal('deny'), tools: z.array(z.string()), paths: z.array(z.string()).optional() }),
            z.object({ action: z.literal('ask'), tools: z.array(z.string()), paths: z.array(z.string()).optional() }),
          ]),
        )
        .default([]),
      trustedFolders: z.array(z.string()).default([]),
      readOnly: z.boolean().default(false),
      sandbox: z.enum(['off', 'strict', 'loose']).default('loose'),
    })
    .default({}),

  budget: z
    .object({
      maxTokens: z.number().int().positive().optional(),
      maxCostUsd: z.number().positive().optional(),
    })
    .default({}),

  mcp: z
    .object({
      servers: z
        .array(
          z.object({
            name: z.string(),
            command: z.string(),
            args: z.array(z.string()).optional(),
            env: z.record(z.string()).optional(),
          }),
        )
        .default([]),
    })
    .default({ servers: [] }),

  telemetry: z
    .object({
      enabled: z.boolean().default(true),
      logFile: z.string().optional(),
    })
    .default({}),

  keybindings: z.array(KeyBindingSchema).default([]),

  customCommands: z.array(z.string()).default([]),
});

export type DuetConfig = z.infer<typeof ConfigSchema>;

export const DEFAULT_CONFIG: DuetConfig = {
  defaultProvider: 'anthropic',
  defaultModel: 'claude-sonnet-4-6',
  providers: { anthropic: {}, gemini: {} },
  mode: 'solo',
  theme: 'duet',
  permissions: {
    default: 'ask',
    rules: [],
    trustedFolders: [],
    readOnly: false,
    sandbox: 'loose',
  },
  budget: {},
  mcp: { servers: [] },
  telemetry: { enabled: true },
  keybindings: [],
  customCommands: [],
};

export const DEFAULT_KEYBINDINGS = [
  { action: 'submit', key: 'Enter', description: 'Submit prompt' },
  { action: 'multiline', key: 'shift+Enter', description: 'New line' },
  { action: 'cancel', key: 'Esc', description: 'Cancel current operation' },
  { action: 'history_prev', key: 'up', description: 'Previous message' },
  { action: 'history_next', key: 'down', description: 'Next message' },
  { action: 'palette', key: 'ctrl+k', description: 'Open command palette' },
  { action: 'clear', key: 'ctrl+l', description: 'Clear screen' },
  { action: 'interrupt', key: 'ctrl+c', description: 'Interrupt agent' },
  { action: 'quit', key: 'ctrl+d', description: 'Quit (when input empty)' },
  { action: 'mention', key: '@', description: 'Mention a file' },
];
