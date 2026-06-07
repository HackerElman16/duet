/**
 * Export session to Markdown. Used by /export and the CLI non-interactive mode.
 */

import type { ProviderMessage, SessionMetadata } from '../types.js';

export function exportToMarkdown(
  meta: SessionMetadata,
  messages: readonly ProviderMessage[],
): string {
  const lines: string[] = [];
  lines.push(`# ${meta.title}`);
  lines.push('');
  lines.push(`- **Session:** ${meta.id}`);
  lines.push(`- **Created:** ${new Date(meta.createdAt).toISOString()}`);
  lines.push(`- **Mode:** ${meta.mode}`);
  if (meta.primary) lines.push(`- **Primary:** ${meta.primary.provider}/${meta.primary.model}`);
  if (meta.secondary) lines.push(`- **Secondary:** ${meta.secondary.provider}/${meta.secondary.model}`);
  lines.push('');

  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]!;
    if (m.role === 'system') continue;
    const role = m.role === 'assistant' ? 'Assistant' : m.role === 'user' ? 'User' : 'Tool';
    lines.push(`## ${i + 1}. ${role}`);
    lines.push('');
    for (const block of m.content) {
      if (block.type === 'text') {
        lines.push(block.text);
        lines.push('');
      } else if (block.type === 'thinking') {
        lines.push(`> _Thinking:_ ${block.text}`);
        lines.push('');
      } else if (block.type === 'tool_call') {
        lines.push(`\`\`\`json`);
        lines.push(`Tool call: ${block.name}(${JSON.stringify(block.args)})`);
        lines.push(`\`\`\``);
        lines.push('');
      } else if (block.type === 'tool_result') {
        const content = typeof block.result === 'string' ? block.result : JSON.stringify(block.result, null, 2);
        lines.push(`\`\`\``);
        lines.push(content.length > 2000 ? content.slice(0, 2000) + '\n... [truncated]' : content);
        lines.push(`\`\`\``);
        lines.push('');
      }
    }
  }
  return lines.join('\n');
}

export function exportToJson(meta: SessionMetadata, messages: readonly ProviderMessage[]): string {
  return JSON.stringify({ metadata: meta, messages }, null, 2);
}
