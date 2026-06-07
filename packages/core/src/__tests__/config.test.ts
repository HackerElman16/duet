/**
 * Tests for the config loader and schema.
 */

import { describe, it, expect } from 'vitest';
import { ConfigSchema, DEFAULT_CONFIG } from '../config/schema.js';

describe('config', () => {
  it('default config is valid', () => {
    expect(() => ConfigSchema.parse(DEFAULT_CONFIG)).not.toThrow();
  });

  it('rejects unknown provider', () => {
    expect(() =>
      ConfigSchema.parse({ ...DEFAULT_CONFIG, defaultProvider: 'openai' as never }),
    ).toThrow();
  });

  it('rejects invalid mode', () => {
    expect(() =>
      ConfigSchema.parse({ ...DEFAULT_CONFIG, mode: 'bogus' as never }),
    ).toThrow();
  });

  it('rejects invalid permission action', () => {
    expect(() =>
      ConfigSchema.parse({
        ...DEFAULT_CONFIG,
        permissions: { ...DEFAULT_CONFIG.permissions, rules: [{ action: 'nope' as never, tools: [] }] },
      }),
    ).toThrow();
  });

  it('accepts minimal config', () => {
    const c = ConfigSchema.parse({});
    expect(c.defaultProvider).toBe('anthropic');
    expect(c.theme).toBe('duet');
  });

  it('valid theme names', () => {
    for (const t of ['duet', 'dark', 'light', 'high-contrast']) {
      const c = ConfigSchema.parse({ theme: t });
      expect(c.theme).toBe(t);
    }
  });
});
