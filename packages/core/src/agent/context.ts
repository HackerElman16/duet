/**
 * Context manager. Tracks token usage against model context windows, decides
 * when to compact, and assembles the message list from session history plus
 * the current prompt plus any @-mentions.
 */

import type { ContentBlock, ModelInfo, Provider, ProviderMessage, Usage } from '../types.js';
import { findModelInfo } from '../providers/registry.js';
import { logger } from '../logger/index.js';

export interface ContextConfig {
  model: string;
  providers: Provider[];
  reserveForOutput: number;
  warningThreshold: number; // 0..1
}

export interface ContextStatus {
  usedTokens: number;
  windowSize: number;
  reserveForOutput: number;
  percentUsed: number;
  shouldCompact: boolean;
  shouldWarn: boolean;
}

export class ContextManager {
  private config: ContextConfig;
  private modelInfo: ModelInfo | undefined;

  constructor(config: ContextConfig) {
    this.config = config;
    this.modelInfo = findModelInfo(config.model, config.providers);
  }

  setModel(model: string): void {
    this.config = { ...this.config, model };
    this.modelInfo = findModelInfo(model, this.config.providers);
  }

  getModelInfo(): ModelInfo | undefined {
    return this.modelInfo;
  }

  getWindowSize(): number {
    return this.modelInfo?.contextWindow ?? 200_000;
  }

  getReserveForOutput(): number {
    return this.config.reserveForOutput;
  }

  async computeStatus(messages: ProviderMessage[]): Promise<ContextStatus> {
    const used = await this.estimateTokens(messages);
    const window = this.getWindowSize();
    const effective = Math.max(1, window - this.config.reserveForOutput);
    const percent = used / effective;
    return {
      usedTokens: used,
      windowSize: window,
      reserveForOutput: this.config.reserveForOutput,
      percentUsed: percent,
      shouldCompact: percent > 0.85,
      shouldWarn: percent > this.config.warningThreshold,
    };
  }

  async estimateTokens(messages: ProviderMessage[]): Promise<number> {
    if (this.modelInfo) {
      for (const p of this.config.providers) {
        const info = p.listModels().find((m) => m.id === this.config.model);
        if (!info) continue;
        try {
          return await p.countTokens(messages, this.config.model);
        } catch (e) {
          logger.debug('countTokens failed; using char estimate', { error: String(e) });
        }
      }
    }
    // Fallback estimate: 4 chars ≈ 1 token
    const chars = messages.reduce((acc, m) => {
      return acc + m.content.reduce((a, b) => {
        if (b.type === 'text') return a + b.text.length;
        if (b.type === 'thinking') return a + b.text.length;
        if (b.type === 'tool_call') return a + JSON.stringify(b.args).length + b.name.length;
        if (b.type === 'tool_result') return a + JSON.stringify(b.result).length;
        return a;
      }, 0);
    }, 0);
    return Math.ceil(chars / 4);
  }

  /**
   * Compact: keep system + first user message, plus last N messages.
   * Replace the middle with a single summary block.
   */
  compact(messages: ProviderMessage[], summary: string, keepLast = 8): ProviderMessage[] {
    if (messages.length <= keepLast + 1) return messages;
    const system = messages.find((m) => m.role === 'system');
    const first = messages.find((m) => m.role === 'user');
    const tail = messages.slice(-keepLast);
    const summaryMsg: ProviderMessage = {
      role: 'user',
      content: [
        {
          type: 'text',
          text: `[Earlier conversation summary]\n${summary}\n[End summary — conversation continues below]`,
        },
      ],
    };
    const out: ProviderMessage[] = [];
    if (system) out.push(system);
    if (first && !out.includes(first)) out.push(first);
    out.push(summaryMsg);
    out.push(...tail);
    return out;
  }

  /**
   * Resolve @-mentions in a prompt. @path/to/file → inline file content.
   * @folder → tree summary.
   */
  async resolveMentions(prompt: string, cwd: string): Promise<{ resolved: string; mentioned: string[] }> {
    const matches = Array.from(prompt.matchAll(/@([^\s,;]+)/g));
    const mentioned: string[] = [];
    if (matches.length === 0) return { resolved: prompt, mentioned };

    let resolved = prompt;
    for (const m of matches) {
      const target = m[1]!;
      if (target.startsWith('http')) continue;
      try {
        const path = await import('node:path');
        const fs = await import('node:fs/promises');
        const abs = path.isAbsolute(target) ? target : path.resolve(cwd, target);
        const stat = await fs.stat(abs).catch(() => null);
        if (!stat) continue;
        if (stat.isFile()) {
          const content = await fs.readFile(abs, 'utf-8');
          const truncated = content.length > 8000 ? content.slice(0, 8000) + '\n...[truncated]' : content;
          resolved = resolved.replace(
            `@${target}`,
            `@${target}\n\`\`\`\n${truncated}\n\`\`\``,
          );
          mentioned.push(abs);
        } else if (stat.isDirectory()) {
          const fg = (await import('fast-glob')).default;
          const files = await fg('**/*', { cwd: abs, onlyFiles: true, ignore: ['**/node_modules/**', '**/.git/**'] });
          const tree = files.slice(0, 50).join('\n');
          resolved = resolved.replace(`@${target}`, `@${target}\n${tree}\n${files.length > 50 ? `...and ${files.length - 50} more` : ''}`);
          mentioned.push(abs);
        }
      } catch {
        // leave mention as-is on failure
      }
    }
    return { resolved, mentioned };
  }
}

export function emptyAssistantMessage(text: string = ''): ProviderMessage {
  return {
    role: 'assistant',
    content: text ? [{ type: 'text', text }] : [],
  };
}

export function mergeUsage(a: Usage, b: Usage): Usage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    totalTokens: a.totalTokens + b.totalTokens,
    cacheReadTokens: (a.cacheReadTokens ?? 0) + (b.cacheReadTokens ?? 0),
    cacheWriteTokens: (a.cacheWriteTokens ?? 0) + (b.cacheWriteTokens ?? 0),
  };
}

export function totalUsage(usages: Usage[]): Usage {
  return usages.reduce<Usage>(
    (acc, u) => mergeUsage(acc, u),
    {
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
    },
  );
}

export function toProviderMessage(role: ProviderMessage['role'], blocks: ContentBlock[]): ProviderMessage {
  return { role, content: blocks };
}
