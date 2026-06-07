/**
 * Slash command registry. Built-in commands plus dynamic loading from
 * .duet/commands/*.md (one file per command; the file content becomes the
 * prompt template).
 */

import * as fs from 'node:fs/promises';
import * as fssync from 'node:fs';
import * as path from 'node:path';
import type { Orchestrator } from '@duet/core/agent/index.js';
import type { DuetConfig } from '@duet/core/config/index.js';

export interface CommandContext {
  orchestrator: Orchestrator;
  config: DuetConfig;
  cwd: string;
  args: string[];
  setMode: (mode: 'solo' | 'duet' | 'race' | 'relay' | 'council' | 'debate') => void;
  setModel: (provider: 'anthropic' | 'gemini', model: string) => void;
  setSecondary?: (provider: 'anthropic' | 'gemini', model: string) => void;
  setTheme: (theme: 'duet' | 'dark' | 'light' | 'high-contrast') => void;
  showHelp: () => void;
  showStats: () => void;
  showSettings: () => void;
  showCheckpoints: () => void;
  clearMessages: () => void;
  quit: () => void;
  pushSystem: (text: string) => void;
  checkpoint: (description: string, filePaths: string[]) => Promise<void>;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  togglePlan: () => void;
  diffCurrent: () => string | undefined;
  openPalette: () => void;
}

export interface SlashCommand {
  name: string;
  description: string;
  category: string;
  execute(ctx: CommandContext): Promise<void> | void;
  hidden?: boolean;
}

class CommandRegistry {
  private cmds = new Map<string, SlashCommand>();

  register(c: SlashCommand): this {
    this.cmds.set(c.name, c);
    return this;
  }

  unregister(name: string): this {
    this.cmds.delete(name);
    return this;
  }

  get(name: string): SlashCommand | undefined {
    return this.cmds.get(name);
  }

  list(): SlashCommand[] {
    return Array.from(this.cmds.values()).filter((c) => !c.hidden);
  }

  matches(partial: string): SlashCommand[] {
    return this.list().filter((c) => c.name.startsWith(partial));
  }
}

export const commandRegistry = new CommandRegistry();
export { CommandRegistry };

// Built-in commands
commandRegistry.register({
  name: '/help',
  description: 'Show all commands',
  category: 'general',
  execute(ctx) {
    ctx.showHelp();
  },
});

commandRegistry.register({
  name: '/clear',
  description: 'Clear the screen / reset messages',
  category: 'general',
  execute(ctx) {
    ctx.clearMessages();
  },
});

commandRegistry.register({
  name: '/quit',
  description: 'Exit Duet',
  category: 'general',
  execute(ctx) {
    ctx.quit();
  },
});

commandRegistry.register({
  name: '/exit',
  description: 'Alias for /quit',
  category: 'general',
  execute(ctx) {
    ctx.quit();
  },
});

commandRegistry.register({
  name: '/model',
  description: 'Set model: /model <anthropic|gemini> <model>',
  category: 'configuration',
  execute(ctx) {
    const [provider, ...rest] = ctx.args;
    const model = rest.join(' ');
    if (!provider || !model) {
      ctx.pushSystem('Usage: /model <anthropic|gemini> <model-id>');
      return;
    }
    if (provider !== 'anthropic' && provider !== 'gemini') {
      ctx.pushSystem(`Unknown provider: ${provider}`);
      return;
    }
    ctx.setModel(provider, model);
    ctx.pushSystem(`Model set: ${provider}/${model}`);
  },
});

commandRegistry.register({
  name: '/mode',
  description: 'Set mode: solo | duet | race | relay | council | debate',
  category: 'configuration',
  execute(ctx) {
    const mode = ctx.args[0] as 'solo' | 'duet' | 'race' | 'relay' | 'council' | 'debate' | undefined;
    const valid = ['solo', 'duet', 'race', 'relay', 'council', 'debate'];
    if (!mode || !valid.includes(mode)) {
      ctx.pushSystem(`Usage: /mode <${valid.join('|')}>`);
      return;
    }
    ctx.setMode(mode);
    ctx.pushSystem(`Mode set: ${mode}`);
  },
});

commandRegistry.register({
  name: '/theme',
  description: 'Set theme: duet | dark | light | high-contrast',
  category: 'configuration',
  execute(ctx) {
    const t = ctx.args[0] as 'duet' | 'dark' | 'light' | 'high-contrast' | undefined;
    if (!t || !['duet', 'dark', 'light', 'high-contrast'].includes(t)) {
      ctx.pushSystem('Usage: /theme <duet|dark|light|high-contrast>');
      return;
    }
    ctx.setTheme(t);
    ctx.pushSystem(`Theme set: ${t}`);
  },
});

commandRegistry.register({
  name: '/plan',
  description: 'Toggle plan mode (read-only planning before execution)',
  category: 'agent',
  execute(ctx) {
    ctx.togglePlan();
  },
});

commandRegistry.register({
  name: '/diff',
  description: 'Show the current pending diff',
  category: 'agent',
  execute(ctx) {
    const d = ctx.diffCurrent();
    if (!d) ctx.pushSystem('No pending changes.');
  },
});

commandRegistry.register({
  name: '/checkpoint',
  description: 'Create a checkpoint: /checkpoint <description>',
  category: 'history',
  execute(ctx) {
    const description = ctx.args.join(' ').trim() || 'manual checkpoint';
    ctx.checkpoint(description, []).then(() => {
      ctx.pushSystem(`Checkpoint created: ${description}`);
    });
  },
});

commandRegistry.register({
  name: '/undo',
  description: 'Restore the previous checkpoint',
  category: 'history',
  execute(ctx) {
    ctx.undo().then(
      () => ctx.pushSystem('Undone.'),
      (e) => ctx.pushSystem(`Undo failed: ${(e as Error).message}`),
    );
  },
});

commandRegistry.register({
  name: '/redo',
  description: 'Re-apply a checkpoint after undo',
  category: 'history',
  execute(ctx) {
    ctx.redo().then(
      () => ctx.pushSystem('Redone.'),
      (e) => ctx.pushSystem(`Redo failed: ${(e as Error).message}`),
    );
  },
});

commandRegistry.register({
  name: '/cost',
  description: 'Show the cumulative cost for this session',
  category: 'stats',
  execute(ctx) {
    ctx.showStats();
  },
});

commandRegistry.register({
  name: '/tokens',
  description: 'Show token usage breakdown',
  category: 'stats',
  execute(ctx) {
    ctx.showStats();
  },
});

commandRegistry.register({
  name: '/stats',
  description: 'Show stats dashboard (tokens, cost, by-model)',
  category: 'stats',
  execute(ctx) {
    ctx.showStats();
  },
});

commandRegistry.register({
  name: '/resume',
  description: 'Resume a previous session by id',
  category: 'history',
  execute(ctx) {
    ctx.pushSystem('Use /resume <id> in a future build; sessions live in ~/.duet/sessions/');
  },
});

commandRegistry.register({
  name: '/compare',
  description: 'Run the same prompt on both providers and compare',
  category: 'agent',
  execute(ctx) {
    ctx.setMode('race');
    ctx.pushSystem('Compare mode: enabled. Type a prompt to run on both providers.');
  },
});

commandRegistry.register({
  name: '/mcp',
  description: 'Manage MCP server connections',
  category: 'integration',
  execute(ctx) {
    ctx.pushSystem(`MCP servers configured: ${ctx.config.mcp.servers.length}`);
    for (const s of ctx.config.mcp.servers) {
      ctx.pushSystem(`  - ${s.name}: ${s.command} ${(s.args ?? []).join(' ')}`);
    }
  },
});

commandRegistry.register({
  name: '/keys',
  description: 'Show current keybindings',
  category: 'configuration',
  execute(ctx) {
    ctx.pushSystem('Keybindings:');
    for (const k of ctx.config.keybindings) {
      ctx.pushSystem(`  ${k.key.padEnd(14)} ${k.action}${k.description ? ' — ' + k.description : ''}`);
    }
  },
});

commandRegistry.register({
  name: '/init',
  description: 'Create a DUET.md memory file in the project',
  category: 'project',
  execute(ctx) {
    const target = path.join(ctx.cwd, 'DUET.md');
    if (fssync.existsSync(target)) {
      ctx.pushSystem(`DUET.md already exists at ${target}`);
      return;
    }
    const template = `# Project Memory (Duet)\n\nDescribe your project's conventions, architecture, and any guidance for the agent here.\n\n## Conventions\n- \n\n## Architecture\n- \n\n## Notes\n- \n`;
    fs.writeFile(target, template, 'utf-8').then(
      () => ctx.pushSystem(`Created ${target}`),
      (e) => ctx.pushSystem(`Failed: ${(e as Error).message}`),
    );
  },
});

commandRegistry.register({
  name: '/palette',
  description: 'Open the slash command palette',
  category: 'general',
  execute(ctx) {
    ctx.openPalette();
  },
});

/**
 * Load custom commands from .duet/commands/*.md. Each file is a command
 * whose content is used as a prompt template.
 */
export async function loadCustomCommands(cwd: string): Promise<SlashCommand[]> {
  const dir = path.join(cwd, '.duet', 'commands');
  if (!fssync.existsSync(dir)) return [];
  const files = await fs.readdir(dir).catch(() => []);
  const out: SlashCommand[] = [];
  for (const f of files) {
    if (!f.endsWith('.md')) continue;
    const name = '/' + f.replace(/\.md$/, '');
    const content = await fs.readFile(path.join(dir, f), 'utf-8').catch(() => '');
    out.push({
      name,
      description: `Custom command from ${f}`,
      category: 'custom',
      async execute(ctx) {
        const argsText = ctx.args.join(' ');
        const prompt = content.replace(/\{\{args\}\}/g, argsText);
        ctx.pushSystem(`Running custom command ${name}…`);
        await ctx.orchestrator.runTurn({
          prompt,
          signal: new AbortController().signal,
          cwd: ctx.cwd,
          onEvent: () => {},
        });
      },
    });
  }
  return out;
}

export async function registerCustomCommands(cwd: string): Promise<number> {
  const cmds = await loadCustomCommands(cwd);
  for (const c of cmds) commandRegistry.register(c);
  return cmds.length;
}
