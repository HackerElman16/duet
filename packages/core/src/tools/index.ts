/**
 * Tool registry aggregate. Constructs a default registry with all built-in
 * tools registered.
 */

import { ToolRegistry, type RegisteredTool } from './types.js';
import {
  readFileTool,
  writeFileTool,
  editFileTool,
  multiEditTool,
  listDirTool,
  applyPatchTool,
} from './files.js';
import { runShellTool } from './shell.js';
import { globTool, grepTool } from './search.js';
import { fetchUrlTool } from './web.js';
import { todoWriteTool, todoReadTool } from './todo.js';

export const BUILTIN_TOOLS: RegisteredTool[] = [
  readFileTool,
  writeFileTool,
  editFileTool,
  multiEditTool,
  listDirTool,
  applyPatchTool,
  runShellTool,
  globTool,
  grepTool,
  fetchUrlTool,
  todoWriteTool,
  todoReadTool,
];

export function createDefaultRegistry(): ToolRegistry {
  const r = new ToolRegistry();
  for (const t of BUILTIN_TOOLS) r.register(t);
  return r;
}

export { ToolRegistry, type RegisteredTool } from './types.js';
export { readFileTool, writeFileTool, editFileTool, multiEditTool, listDirTool, applyPatchTool } from './files.js';
export { runShellTool } from './shell.js';
export { globTool, grepTool } from './search.js';
export { fetchUrlTool } from './web.js';
export { todoWriteTool, todoReadTool, getTodos, resetTodos } from './todo.js';
export { evaluatePermission, policyToSummary, filterToolsByPolicy } from './permissions.js';
export { checkSandbox, describeSandbox, type SandboxConfig } from './sandbox.js';
export { connectMcpServer, disconnectMcpServer, getMcpConnections, registerMcpTools, unregisterMcpTools, type McpServerConfig } from './mcp.js';
