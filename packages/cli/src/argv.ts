/**
 * CLI entry point. Parses argv and either launches the interactive TUI
 * (default) or runs in non-interactive mode (headless, prints to stdout).
 */

import React from 'react';
import { render } from 'ink';
import { Command, InvalidArgumentError } from 'commander';
import { App } from './App.js';
import { loadConfig, getApiKey, type DuetConfig } from '@duet/core/config/index.js';
import { createProvider } from '@duet/core/providers/registry.js';
import { Orchestrator } from '@duet/core/agent/index.js';
import { createDefaultRegistry } from '@duet/core/tools/index.js';
import { logger } from '@duet/core/logger/index.js';
import { envStr, envFlag } from '@duet/core/utils/index.js';

const VERSION = '0.1.0';

export interface ParsedArgs {
  prompt?: string;
  promptFile?: string;
  mode?: 'solo' | 'duet' | 'race' | 'relay' | 'council' | 'debate';
  provider?: 'anthropic' | 'gemini';
  model?: string;
  secondaryProvider?: 'anthropic' | 'gemini';
  secondaryModel?: string;
  judgeProvider?: 'anthropic' | 'gemini';
  judgeModel?: string;
  theme?: 'duet' | 'dark' | 'light' | 'high-contrast';
  cwd?: string;
  configFile?: string;
  yes?: boolean;
  readOnly?: boolean;
  print?: boolean;
  json?: boolean;
  maxTokens?: number;
  maxCost?: number;
  mcpServer?: string[];
  verbose?: boolean;
  version?: boolean;
  help?: boolean;
  nonInteractive?: boolean;
  headless?: boolean;
}

export function buildProgram(): Command {
  const program = new Command();
  program
    .name('duet')
    .description('Unified CLI for Claude + Gemini')
    .version(VERSION)
    .option('-p, --prompt <text>', 'Run a single prompt and print the result')
    .option('--prompt-file <path>', 'Read prompt from a file')
    .option('-m, --mode <mode>', 'Orchestrator mode', (value: string) => {
      const allowed = ['solo', 'duet', 'race', 'relay', 'council', 'debate'] as const;
      if (!(allowed as readonly string[]).includes(value)) {
        throw new InvalidArgumentError(`Invalid mode: ${value}. Allowed: ${allowed.join(', ')}`);
      }
      return value;
    })
    .option('--provider <id>', 'Primary provider')
    .option('--model <id>', 'Primary model')
    .option('--secondary-provider <id>', 'Secondary provider')
    .option('--secondary-model <id>', 'Secondary model')
    .option('--judge-provider <id>', 'Judge provider')
    .option('--judge-model <id>', 'Judge model')
    .option('--theme <name>', 'Theme name')
    .option('-C, --cwd <path>', 'Working directory')
    .option('--config <path>', 'Use a specific config file')
    .option('-y, --yes', 'Auto-approve all tool actions')
    .option('--read-only', 'Disallow all write/edit/shell tools')
    .option('--print', 'Print final response and exit (no TUI)')
    .option('--json', 'Print result as JSON')
    .option('--max-tokens <n>', 'Abort if total tokens exceed n', (v) => parseInt(v, 10))
    .option('--max-cost <usd>', 'Abort if total cost exceeds n USD', parseFloat)
    .option('--mcp-server <name=cmd>', 'Register an MCP server (repeatable)', collectPairs, [])
    .option('-v, --verbose', 'Verbose logging')
    .option('--non-interactive', 'Do not launch TUI; require --print or --prompt')
    .option('--headless', 'Alias for --non-interactive --print')
    .allowUnknownOption(false);

  return program;
}

function collectPairs(value: string, prev: string[]): string[] {
  return [...prev, value];
}

export async function runInteractive(args: ParsedArgs, config: DuetConfig, cwd: string, prompt?: string): Promise<void> {
  const tree = render(React.createElement(App, { config, cwd, initialPrompt: prompt, nonInteractive: !!args.headless }));
  await tree.waitUntilExit();
}

export async function runHeadless(args: ParsedArgs, config: DuetConfig, cwd: string, prompt: string): Promise<number> {
  const anthropicKey = getApiKey(config, 'anthropic') ?? envStr('ANTHROPIC_API_KEY');
  const geminiKey = getApiKey(config, 'gemini') ?? envStr('GEMINI_API_KEY');
  const primary = args.provider ?? config.defaultProvider;
  const primaryModel = args.model ?? config.defaultModel;
  const key = primary === 'anthropic' ? anthropicKey : geminiKey;
  if (!key) {
    process.stderr.write(`Error: missing API key for ${primary}\n`);
    return 2;
  }
  const provider = createProvider(primary, { apiKey: key, baseUrl: config.providers[primary]?.baseUrl });
  const registry = createDefaultRegistry();
  const orchestrator = new Orchestrator({
    providers: [provider],
    registry,
    policy: config.permissions as never,
    primary: { provider: primary, model: primaryModel },
  });
  const ctrl = new AbortController();
  process.on('SIGINT', () => ctrl.abort());

  try {
    const result = await orchestrator.runTurn({
      prompt,
      mode: (args.mode ?? config.mode) as 'solo' | 'duet' | 'race' | 'relay' | 'council' | 'debate',
      signal: ctrl.signal,
      cwd,
      onEvent: (e) => {
        if (e.type === 'text' && !args.json) process.stdout.write(e.text);
        if (e.type === 'tool_call' && !args.json) process.stderr.write(`[tool] ${e.name}\n`);
      },
    });
    if (args.json) {
      process.stdout.write(JSON.stringify({
        text: result.finalText,
        usage: result.usage,
        costUsd: result.costUsd,
        mode: result.mode,
        steps: result.steps.length,
        startedAt: result.startedAt,
        endedAt: result.endedAt,
      }, null, 2) + '\n');
    } else {
      process.stdout.write('\n');
    }
    return 0;
  } catch (e) {
    const err = e as Error;
    process.stderr.write(`Error: ${err.message}\n`);
    if (envFlag('DUET_DEBUG', false)) {
      process.stderr.write((err.stack ?? '') + '\n');
    }
    return 1;
  }
}
