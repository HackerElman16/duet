/**
 * MCP (Model Context Protocol) integration. Connects to MCP servers, lists
 * their tools, and registers them with the local tool registry.
 */

import { z } from 'zod';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { buildToolSpec, type RegisteredTool, type ToolContext, type ToolRegistry } from './types.js';
import { ToolExecutionError } from '../errors/index.js';
import { zodToJsonSchema } from './types.js';
import { logger } from '../logger/index.js';

export interface McpServerConfig {
  name: string;
  command: string;
  args?: string[];
  env?: Record<string, string>;
}

interface McpConnection {
  name: string;
  client: Client;
  tools: { name: string; description: string; inputSchema: Record<string, unknown> }[];
}

const connections = new Map<string, McpConnection>();

export async function connectMcpServer(cfg: McpServerConfig): Promise<McpConnection> {
  if (connections.has(cfg.name)) return connections.get(cfg.name)!;
  const transport = new StdioClientTransport({
    command: cfg.command,
    args: cfg.args ?? [],
    env: { ...(process.env as Record<string, string>), ...(cfg.env ?? {}) },
  });
  const client = new Client(
    { name: 'duet', version: '0.1.0' },
    { capabilities: {} },
  );
  try {
    await client.connect(transport);
  } catch (e) {
    throw new ToolExecutionError('mcp', `Failed to connect to ${cfg.name}: ${String(e)}`, e);
  }
  const toolsResult = await client.listTools();
  const tools = toolsResult.tools.map((t) => ({
    name: `mcp_${cfg.name}_${t.name}`,
    description: t.description ?? '',
    inputSchema: (t.inputSchema as Record<string, unknown>) ?? { type: 'object', properties: {} },
  }));
  const conn: McpConnection = { name: cfg.name, client, tools };
  connections.set(cfg.name, conn);
  logger.info('Connected to MCP server', { name: cfg.name, tools: tools.length });
  return conn;
}

export async function disconnectMcpServer(name: string): Promise<void> {
  const conn = connections.get(name);
  if (!conn) return;
  try {
    await conn.client.close();
  } catch (e) {
    logger.warn('Failed to close MCP client', { name, error: String(e) });
  }
  connections.delete(name);
}

export function getMcpConnections(): McpConnection[] {
  return Array.from(connections.values());
}

export function registerMcpTools(registry: ToolRegistry, conn: McpConnection): void {
  for (const t of conn.tools) {
    const realName = t.name.replace(`mcp_${conn.name}_`, '');
    const mcpName = t.name;
    const tool: RegisteredTool = {
      name: mcpName,
      description: `[${conn.name}] ${t.description}`,
      destructive: false,
      schema: jsonSchemaToZod(t.inputSchema),
      inputSchema: t.inputSchema,
      validate(args) {
        return this.schema.parse(args);
      },
      spec() {
        return buildToolSpec(this.name, this.description, this.schema);
      },
      formatResult(result) {
        const r = result as { content?: unknown };
        if (typeof r === 'string') return r;
        return JSON.stringify(r);
      },
      async execute(args, _ctx: ToolContext) {
        const result = await conn.client.callTool({
          name: realName,
          arguments: args as Record<string, unknown>,
        });
        return result;
      },
    };
    registry.register(tool);
  }
}

export function unregisterMcpTools(registry: ToolRegistry, conn: McpConnection): void {
  for (const t of conn.tools) {
    registry.unregister(t.name);
  }
}

function jsonSchemaToZod(schema: Record<string, unknown>): z.ZodTypeAny {
  if (Object.keys(schema).length === 0) return z.any();
  const type = schema.type as string | undefined;
  if (type === 'string') return z.string();
  if (type === 'number' || type === 'integer') return z.number();
  if (type === 'boolean') return z.boolean();
  if (type === 'array') {
    const items = (schema.items as Record<string, unknown>) ?? {};
    return z.array(jsonSchemaToZod(items));
  }
  if (type === 'object') {
    const shape: Record<string, z.ZodTypeAny> = {};
    const props = (schema.properties as Record<string, Record<string, unknown>>) ?? {};
    const required = new Set(((schema.required as string[]) ?? []));
    for (const [k, v] of Object.entries(props)) {
      shape[k] = required.has(k) ? jsonSchemaToZod(v) : jsonSchemaToZod(v).optional();
    }
    return z.object(shape).passthrough();
  }
  return z.any();
}
