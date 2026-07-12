import { logger } from '../observability/logger';
import type { McpTool, McpResource } from './types';
import { getConnectedServers, callTool as clientCallTool } from './client';
import { checkToolAllowed } from './permissions';

const registeredLocalTools: McpTool[] = [];
const registeredLocalResources: McpResource[] = [];
const localToolHandlers: Map<string, (args: Record<string, unknown>) => Promise<{ success: boolean; content?: unknown; error?: string }>> = new Map();

export function registerLocalTool(tool: McpTool): void {
  const existing = registeredLocalTools.findIndex(t => t.name === tool.name);
  if (existing >= 0) {
    registeredLocalTools[existing] = tool;
  } else {
    registeredLocalTools.push(tool);
  }
}

export function unregisterLocalTool(toolName: string): void {
  const idx = registeredLocalTools.findIndex(t => t.name === toolName);
  if (idx >= 0) registeredLocalTools.splice(idx, 1);
}

export function getLocalTools(): McpTool[] {
  return [...registeredLocalTools];
}

export function getLocalResources(): McpResource[] {
  return [...registeredLocalResources];
}

export function registerLocalResource(resource: McpResource): void {
  const existing = registeredLocalResources.findIndex(r => r.uri === resource.uri);
  if (existing >= 0) {
    registeredLocalResources[existing] = resource;
  } else {
    registeredLocalResources.push(resource);
  }
}

export async function executeToolCall(args: {
  agentId?: string;
  serverId: string;
  toolName: string;
  toolArgs: Record<string, unknown>;
}): Promise<{ success: boolean; content?: unknown; error?: string }> {
  const permCheck = checkToolAllowed(args);
  if (!permCheck.allowed) {
    return { success: false, error: permCheck.reason };
  }

  if (args.serverId === '_local') {
    const tool = registeredLocalTools.find(t => t.name === args.toolName);
    if (!tool) {
      return { success: false, error: `Local tool '${args.toolName}' not found` };
    }
    const handler = localToolHandlers.get(args.toolName);
    if (handler) {
      return handler(args.toolArgs);
    }
    return { success: true, content: { message: `Tool '${args.toolName}' executed locally`, tool: args.toolName } };
  }

  return clientCallTool(args.serverId, args.toolName, args.toolArgs);
}

export function registerToolHandler(
  toolName: string,
  handler: (args: Record<string, unknown>) => Promise<{ success: boolean; content?: unknown; error?: string }>,
): void {
  localToolHandlers.set(toolName, handler);
}

export function getToolHandler(toolName: string): ((args: Record<string, unknown>) => Promise<{ success: boolean; content?: unknown; error?: string }>) | undefined {
  return localToolHandlers.get(toolName);
}

export function clearLocalState(): void {
  registeredLocalTools.length = 0;
  registeredLocalResources.length = 0;
  localToolHandlers.clear();
}

export async function getServerStatus(): Promise<{
  connected: string[];
  localTools: number;
}> {
  return {
    connected: getConnectedServers(),
    localTools: registeredLocalTools.length,
  };
}
