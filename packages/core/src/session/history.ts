/**
 * History helpers: build a session title from the first user message, search
 * through history, summarize, etc.
 */

import type { ProviderMessage } from '../types.js';

export function buildTitle(messages: readonly ProviderMessage[], max = 50): string {
  for (const m of messages) {
    if (m.role !== 'user') continue;
    const text = m.content
      .filter((b) => b.type === 'text')
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    return text.length > max ? text.slice(0, max - 1) + '…' : text;
  }
  return 'Untitled session';
}

export function findInHistory(
  messages: readonly ProviderMessage[],
  predicate: (m: ProviderMessage) => boolean,
): ProviderMessage | undefined {
  return messages.find(predicate);
}

export function lastUserMessage(messages: readonly ProviderMessage[]): ProviderMessage | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]!.role === 'user') return messages[i];
  }
  return undefined;
}

export function lastAssistantMessage(messages: readonly ProviderMessage[]): ProviderMessage | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]!.role === 'assistant') return messages[i];
  }
  return undefined;
}

export function textOf(message: ProviderMessage): string {
  return message.content
    .filter((b) => b.type === 'text')
    .map((b) => (b.type === 'text' ? b.text : ''))
    .join('\n');
}
