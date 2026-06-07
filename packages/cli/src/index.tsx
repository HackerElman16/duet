/**
 * CLI index: parse argv, load config, launch interactive TUI or run headless.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { buildProgram, runInteractive, runHeadless, type ParsedArgs } from './argv.js';
import { loadConfig } from '@duet/core/config/index.js';
import { envFlag, envStr } from '@duet/core/utils/index.js';
import { logger } from '@duet/core/logger/index.js';

async function readPromptFromStdin(): Promise<string | undefined> {
  if (process.stdin.isTTY) return undefined;
  return new Promise((resolve) => {
    let buf = '';
    process.stdin.setEncoding('utf-8');
    process.stdin.on('data', (c) => (buf += c));
    process.stdin.on('end', () => resolve(buf));
    process.stdin.on('error', () => resolve(buf));
  });
}

async function readPromptFromFile(p: string): Promise<string> {
  return fs.promises.readFile(p, 'utf-8');
}

export async function main(argv: string[]): Promise<number> {
  if (envFlag('DUET_DEBUG', false)) logger.setLevel('debug');

  const program = buildProgram();
  // parse
  let parsed: ParsedArgs;
  try {
    program.parse(argv, { from: 'node' });
    parsed = program.opts() as ParsedArgs;
  } catch (e) {
    process.stderr.write(`Argument error: ${(e as Error).message}\n`);
    return 2;
  }

  if (parsed.help) {
    program.help({ error: false });
    return 0;
  }
  if (parsed.version) {
    process.stdout.write(`duet ${'0.1.0'}\n`);
    return 0;
  }

  const cwd = path.resolve(parsed.cwd ?? process.cwd());
  let config;
  try {
    config = await loadConfig({ cwd, file: parsed.configFile });
  } catch (e) {
    process.stderr.write(`Config error: ${(e as Error).message}\n`);
    return 2;
  }
  // Apply CLI overrides
  if (parsed.mode) config.mode = parsed.mode;
  if (parsed.provider) config.defaultProvider = parsed.provider;
  if (parsed.model) config.defaultModel = parsed.model;
  if (parsed.theme) config.theme = parsed.theme;
  if (parsed.readOnly) config.permissions.readOnly = true;
  if (parsed.maxTokens) config.budget.maxTokens = parsed.maxTokens;
  if (parsed.maxCost) config.budget.maxCostUsd = parsed.maxCost;
  if (parsed.yes) config.permissions.default = 'allow';
  if (parsed.secondaryProvider && parsed.secondaryModel) {
    config.secondary = { provider: parsed.secondaryProvider, model: parsed.secondaryModel };
  }
  if (parsed.judgeProvider && parsed.judgeModel) {
    config.judge = { provider: parsed.judgeProvider, model: parsed.judgeModel };
  }
  if (!config.primary) {
    config.primary = { provider: config.defaultProvider, model: config.defaultModel };
  }

  let prompt: string | undefined = parsed.prompt;
  if (!prompt && parsed.promptFile) {
    prompt = await readPromptFromFile(parsed.promptFile);
  }
  if (!prompt) {
    prompt = await readPromptFromStdin();
  }

  // Headless / non-interactive
  if (parsed.nonInteractive || parsed.headless || parsed.print) {
    if (!prompt) {
      process.stderr.write('No prompt provided. Use --prompt, --prompt-file, or pipe via stdin.\n');
      return 2;
    }
    return runHeadless(parsed, config, cwd, prompt);
  }

  // Interactive
  await runInteractive(parsed, config, cwd, prompt);
  return 0;
}
