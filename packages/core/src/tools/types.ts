/**
 * Tool system types and registry. Each tool exports a zod schema for its
 * arguments, a description, and an execute function. Tools are registered
 * with the orchestrator and exposed to models.
 */

import { z } from 'zod';
import type { ToolResult, ToolSpec } from '../types.js';
import type { PermissionPolicy } from '../types.js';
import { ToolInvalidArgsError } from '../errors/index.js';

export interface ToolContext {
  cwd: string;
  signal: AbortSignal;
  policy: PermissionPolicy;
  ask: (question: string) => Promise<boolean>;
  onActivity?: (text: string) => void;
}

export interface RegisteredTool {
  name: string;
  description: string;
  schema: z.ZodTypeAny;
  inputSchema: Record<string, unknown>;
  destructive: boolean;
  execute(args: unknown, ctx: ToolContext): Promise<unknown>;
  formatResult(result: unknown): string;
  spec(): ToolSpec;
  validate(args: unknown): unknown;
}

export class ToolRegistry {
  private tools = new Map<string, RegisteredTool>();

  register(t: RegisteredTool): this {
    this.tools.set(t.name, t);
    return this;
  }

  unregister(name: string): this {
    this.tools.delete(name);
    return this;
  }

  get(name: string): RegisteredTool {
    const t = this.tools.get(name);
    if (!t) throw new Error(`Tool not registered: ${name}`);
    return t;
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  list(): RegisteredTool[] {
    return Array.from(this.tools.values());
  }

  specs(): ToolSpec[] {
    return this.list().map((t) => t.spec());
  }

  async execute(name: string, args: unknown, ctx: ToolContext): Promise<ToolResult> {
    const tool = this.get(name);
    const start = Date.now();
    let parsed: unknown;
    try {
      parsed = tool.schema.parse(args);
    } catch (e) {
      const msg = e instanceof z.ZodError ? e.issues.map((i) => i.message).join('; ') : String(e);
      throw new ToolInvalidArgsError(name, msg);
    }
    const result = await tool.execute(parsed, ctx);
    return {
      callId: '',
      result,
      durationMs: Date.now() - start,
    };
  }
}

export function buildToolSpec(
  name: string,
  description: string,
  schema: z.ZodTypeAny,
): ToolSpec {
  return {
    name,
    description,
    inputSchema: zodToJsonSchema(schema),
  };
}

/**
 * Minimal zod → JSON schema converter for OpenAI/Anthropic tool format.
 * Handles the common subset (object, string, number, boolean, array, enum).
 */
export function zodToJsonSchema(schema: z.ZodTypeAny): Record<string, unknown> {
  const description = (schema as { description?: string }).description;
  const def = (schema as { _def?: unknown })._def as
    | { typeName?: string; type?: string; values?: unknown; innerType?: z.ZodTypeAny; schema?: z.ZodTypeAny }
    | undefined;
  const typeName = def?.typeName ?? def?.type;
  const base: Record<string, unknown> = description ? { description } : {};

  if (schema instanceof z.ZodObject) {
    const shape = schema.shape as Record<string, z.ZodTypeAny>;
    const properties: Record<string, unknown> = {};
    const required: string[] = [];
    for (const [k, v] of Object.entries(shape)) {
      properties[k] = zodToJsonSchema(v);
      if (!(v instanceof z.ZodOptional)) required.push(k);
    }
    return { ...base, type: 'object', properties, ...(required.length ? { required } : {}) };
  }
  if (schema instanceof z.ZodString) {
    return { ...base, type: 'string' };
  }
  if (schema instanceof z.ZodNumber) {
    return { ...base, type: 'number' };
  }
  if (schema instanceof z.ZodBoolean) {
    return { ...base, type: 'boolean' };
  }
  if (schema instanceof z.ZodArray) {
    return { ...base, type: 'array', items: zodToJsonSchema(def?.innerType ?? z.any()) };
  }
  if (schema instanceof z.ZodEnum) {
    return { ...base, type: 'string', enum: def?.values ?? [] };
  }
  if (schema instanceof z.ZodLiteral) {
    const v = (schema as unknown as { value: unknown }).value;
    return { ...base, type: typeof v, enum: [v] };
  }
  if (schema instanceof z.ZodOptional) {
    return zodToJsonSchema(def?.innerType ?? z.any());
  }
  if (schema instanceof z.ZodNullable) {
    return zodToJsonSchema(def?.innerType ?? z.any());
  }
  if (schema instanceof z.ZodUnion) {
    const options = ((schema as unknown as { options: z.ZodTypeAny[] }).options ?? []).map(
      (o) => zodToJsonSchema(o),
    );
    return { ...base, anyOf: options };
  }
  if (schema instanceof z.ZodRecord) {
    return { ...base, type: 'object', additionalProperties: true };
  }
  if (schema instanceof z.ZodAny || schema instanceof z.ZodUnknown) {
    return { ...base };
  }
  return base;
}
