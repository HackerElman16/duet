/**
 * Tests for the tool registry and tool schema→JSON conversion.
 */

import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { ToolRegistry, buildToolSpec, zodToJsonSchema } from '../tools/types.js';

describe('tool registry', () => {
  it('registers and retrieves tools', () => {
    const r = new ToolRegistry();
    const tool = {
      name: 'x',
      description: 'test',
      schema: z.object({ a: z.string() }),
      inputSchema: { type: 'object' },
      destructive: false,
      spec: () => buildToolSpec('x', 'test', z.object({ a: z.string() })),
      validate: (a: unknown) => a,
      formatResult: () => 'ok',
      execute: async () => 'ok',
    };
    r.register(tool);
    expect(r.has('x')).toBe(true);
    expect(r.get('x').name).toBe('x');
  });

  it('throws on unknown tool', () => {
    const r = new ToolRegistry();
    expect(() => r.get('nope')).toThrow();
  });

  it('zodToJsonSchema handles objects with required', () => {
    const s = zodToJsonSchema(z.object({ a: z.string(), b: z.number().optional() }));
    expect(s.type).toBe('object');
    expect((s.properties as Record<string, { type: string }>).a.type).toBe('string');
    expect((s.properties as Record<string, { type: string }>).b.type).toBe('number');
    expect(s.required).toEqual(['a']);
  });

  it('zodToJsonSchema handles enums, arrays, unions', () => {
    expect(zodToJsonSchema(z.enum(['a', 'b', 'c'])).enum).toEqual(['a', 'b', 'c']);
    expect(zodToJsonSchema(z.array(z.string())).type).toBe('array');
    expect(zodToJsonSchema(z.union([z.string(), z.number()])).anyOf).toBeDefined();
  });

  it('zodToJsonSchema handles nullable/optional', () => {
    const s = zodToJsonSchema(z.string().optional().nullable());
    expect(s.type).toBe('string');
  });

  it('specs returns all registered tool specs', () => {
    const r = new ToolRegistry();
    r.register({
      name: 'a',
      description: '',
      schema: z.object({}),
      inputSchema: {},
      destructive: false,
      spec: () => buildToolSpec('a', '', z.object({})),
      validate: (v: unknown) => v,
      formatResult: () => '',
      execute: async () => '',
    });
    const specs = r.specs();
    expect(specs.length).toBe(1);
    expect(specs[0]!.name).toBe('a');
  });
});
