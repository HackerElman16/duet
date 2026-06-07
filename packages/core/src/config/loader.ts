/**
 * Config loader: discovers config from .duetrc.json, duet.config.json,
 * ~/.config/duet/config.json, and env vars. Last write wins.
 */

import * as fs from 'node:fs/promises';
import * as fssync from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { ConfigSchema, DEFAULT_CONFIG, DEFAULT_KEYBINDINGS, type DuetConfig } from './schema.js';
import { logger } from '../logger/index.js';
import { envStr } from '../utils/index.js';

const CONFIG_FILE_NAMES = [
  'duet.config.json',
  '.duetrc.json',
  'duet.config.js',
];

const PROJECT_CONFIG_DIR = '.duet';

export function defaultConfigPath(): string {
  return path.join(os.homedir(), '.config', 'duet', 'config.json');
}

export function projectConfigPath(cwd: string): string {
  return path.join(cwd, PROJECT_CONFIG_DIR, 'config.json');
}

function deepMerge<T extends Record<string, unknown>>(base: T, override: Partial<T>): T {
  const out: Record<string, unknown> = { ...base };
  for (const k of Object.keys(override)) {
    const a = (base as Record<string, unknown>)[k];
    const b = (override as Record<string, unknown>)[k];
    if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
      out[k] = deepMerge(a as Record<string, unknown>, b as Record<string, unknown>);
    } else if (b !== undefined) {
      out[k] = b;
    }
  }
  return out as T;
}

async function tryReadJson(p: string): Promise<Record<string, unknown> | undefined> {
  try {
    const raw = await fs.readFile(p, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function applyEnv(cfg: DuetConfig): DuetConfig {
  const anthropicKey = envStr('ANTHROPIC_API_KEY');
  const geminiKey = envStr('GEMINI_API_KEY');
  const anthropicBase = envStr('ANTHROPIC_BASE_URL');
  const geminiBase = envStr('GEMINI_BASE_URL');
  const provider = envStr('DUET_DEFAULT_PROVIDER') as 'anthropic' | 'gemini' | undefined;
  const model = envStr('DUET_DEFAULT_MODEL');
  const theme = envStr('DUET_THEME') as 'duet' | 'dark' | 'light' | 'high-contrast' | undefined;

  const next: DuetConfig = JSON.parse(JSON.stringify(cfg));
  if (anthropicKey) next.providers.anthropic.apiKey = anthropicKey;
  if (geminiKey) next.providers.gemini.apiKey = geminiKey;
  if (anthropicBase) next.providers.anthropic.baseUrl = anthropicBase;
  if (geminiBase) next.providers.gemini.baseUrl = geminiBase;
  if (provider) next.defaultProvider = provider;
  if (model) next.defaultModel = model;
  if (theme) next.theme = theme;
  return next;
}

export async function loadConfig(opts: { cwd?: string; file?: string } = {}): Promise<DuetConfig> {
  const cwd = opts.cwd ?? process.cwd();
  let merged: Record<string, unknown> = { ...DEFAULT_CONFIG } as Record<string, unknown>;

  const userPath = defaultConfigPath();
  const userCfg = await tryReadJson(userPath);
  if (userCfg) {
    logger.debug('Loaded user config', { path: userPath });
    merged = deepMerge(merged, userCfg);
  }

  if (opts.file) {
    const fileCfg = await tryReadJson(opts.file);
    if (fileCfg) merged = deepMerge(merged, fileCfg);
  } else {
    for (const name of CONFIG_FILE_NAMES) {
      const p = path.join(cwd, name);
      const cfg = await tryReadJson(p);
      if (cfg) {
        logger.debug('Loaded project config', { path: p });
        merged = deepMerge(merged, cfg);
        break;
      }
    }
    const projPath = projectConfigPath(cwd);
    const proj = await tryReadJson(projPath);
    if (proj) {
      logger.debug('Loaded .duet/config.json', { path: projPath });
      merged = deepMerge(merged, proj);
    }
  }

  if (!Array.isArray(merged.keybindings) || (merged.keybindings as unknown[]).length === 0) {
    merged.keybindings = DEFAULT_KEYBINDINGS;
  }

  const withEnv = applyEnv(merged as DuetConfig);
  return ConfigSchema.parse(withEnv);
}

export async function writeConfig(cfg: DuetConfig, opts: { cwd?: string } = {}): Promise<string> {
  const cwd = opts.cwd ?? process.cwd();
  const target = projectConfigPath(cwd);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, JSON.stringify(cfg, null, 2), 'utf-8');
  return target;
}

export function configExists(cwd: string): boolean {
  for (const name of CONFIG_FILE_NAMES) {
    if (fssync.existsSync(path.join(cwd, name))) return true;
  }
  return fssync.existsSync(projectConfigPath(cwd));
}

export function getApiKey(cfg: DuetConfig, provider: 'anthropic' | 'gemini'): string | undefined {
  return cfg.providers[provider]?.apiKey;
}
