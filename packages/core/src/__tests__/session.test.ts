/**
 * Tests for session and history helpers.
 */

import { describe, it, expect } from 'vitest';
import { buildTitle, lastUserMessage, lastAssistantMessage, textOf } from '../session/history.js';
import { exportToMarkdown, exportToJson } from '../session/export.js';

describe('session', () => {
  it('buildTitle uses first user message', () => {
    const t = buildTitle([
      { role: 'system', content: [{ type: 'text', text: 'sys' }] },
      { role: 'user', content: [{ type: 'text', text: 'Please add a button' }] },
      { role: 'assistant', content: [{ type: 'text', text: 'ok' }] },
    ]);
    expect(t).toBe('Please add a button');
  });

  it('buildTitle truncates long messages', () => {
    const long = 'x'.repeat(200);
    const t = buildTitle([{ role: 'user', content: [{ type: 'text', text: long }] }]);
    expect(t.length).toBeLessThanOrEqual(50);
  });

  it('lastUserMessage', () => {
    const m = lastUserMessage([
      { role: 'user', content: [{ type: 'text', text: 'a' }] },
      { role: 'assistant', content: [{ type: 'text', text: 'b' }] },
      { role: 'user', content: [{ type: 'text', text: 'c' }] },
    ]);
    expect(textOf(m!)).toBe('c');
  });

  it('lastAssistantMessage', () => {
    const m = lastAssistantMessage([
      { role: 'assistant', content: [{ type: 'text', text: 'first' }] },
      { role: 'assistant', content: [{ type: 'text', text: 'second' }] },
    ]);
    expect(textOf(m!)).toBe('second');
  });

  it('exportToMarkdown', () => {
    const md = exportToMarkdown(
      { id: 's1', title: 'T', createdAt: 0, updatedAt: 0, mode: 'solo', cwd: '/x', tags: [] },
      [
        { role: 'user', content: [{ type: 'text', text: 'hi' }] },
        { role: 'assistant', content: [{ type: 'text', text: 'hello' }] },
      ],
    );
    expect(md).toContain('# T');
    expect(md).toContain('hi');
    expect(md).toContain('hello');
  });

  it('exportToJson', () => {
    const j = exportToJson(
      { id: 's1', title: 'T', createdAt: 0, updatedAt: 0, mode: 'solo', cwd: '/x', tags: [] },
      [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }],
    );
    expect(JSON.parse(j).messages[0].content[0].text).toBe('hi');
  });
});
