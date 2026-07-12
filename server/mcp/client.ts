import { logger } from '../observability/logger';
import type { McpRegisteredServer, McpTool, McpResource, McpPrompt, McpCallResult } from './types';

interface JsonRpcRequest {
  jsonrpc: '2.0';
  id: string | number;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

const activeConnections = new Map<string, {
  server: McpRegisteredServer;
  process?: { kill: () => void };
  connected: boolean;
}>();

let requestIdCounter = 0;

function nextId(): number {
  return ++requestIdCounter;
}

async function sendJsonRpc(serverId: string, method: string, params?: Record<string, unknown>): Promise<unknown> {
  const conn = activeConnections.get(serverId);
  if (!conn) throw new Error(`No active connection for server '${serverId}'`);
  if (!conn.connected) throw new Error(`Server '${serverId}' is not connected`);

  if (conn.server.transport.type === 'stdio' && conn.process) {
    throw new Error('STDIO transport not yet supported via client API — use streamable-http for remote');
  }

  if (conn.server.transport.type === 'streamable-http') {
    const url = conn.server.transport.url;
    if (!url) throw new Error(`No URL configured for server '${serverId}'`);
    const request: JsonRpcRequest = { jsonrpc: '2.0', id: nextId(), method, params };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), conn.server.transport.timeoutMs || 30000);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (conn.server.transport.apiKey) {
        headers['Authorization'] = `Bearer ${conn.server.transport.apiKey}`;
      }
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(request),
        signal: controller.signal,
      });
      if (!res.ok) {
        const text = await res.text().catch(() => 'Unknown error');
        throw new Error(`HTTP ${res.status}: ${text}`);
      }
      const response: JsonRpcResponse = await res.json();
      if (response.error) {
        throw new Error(`JSON-RPC error [${response.error.code}]: ${response.error.message}`);
      }
      return response.result;
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new Error(`Unsupported transport: ${conn.server.transport.type}`);
}

export async function connectToServer(server: McpRegisteredServer): Promise<void> {
  const existing = activeConnections.get(server.id);
  if (existing?.connected) {
    await disconnectFromServer(server.id);
  }

  activeConnections.set(server.id, { server, connected: false });

  try {
    const serverInfo = await sendJsonRpc(server.id, 'initialize', {
      protocolVersion: '2024-11-05',
      capabilities: { tools: {}, resources: {}, prompts: {} },
      clientInfo: { name: 'aethos-mcp-client', version: '1.0.0' },
    }) as { protocolVersion?: string; capabilities?: Record<string, unknown>; serverInfo?: { name: string; version: string } };

    const conn = activeConnections.get(server.id);
    if (!conn) throw new Error('Connection was closed during initialization');

    conn.server.serverInfo = serverInfo?.serverInfo;
    conn.server.capabilities = {
      tools: !!(serverInfo?.capabilities?.tools),
      resources: !!(serverInfo?.capabilities?.resources),
      prompts: !!(serverInfo?.capabilities?.prompts),
    };
    conn.connected = true;
    conn.server.status = 'connected';
    conn.server.lastSeen = new Date().toISOString();

    await sendJsonRpc(server.id, 'notifications/initialized');

    if (conn.server.capabilities.tools) {
      const toolsResult = await sendJsonRpc(server.id, 'tools/list') as { tools?: McpTool[] };
      conn.server.tools = (toolsResult?.tools || []).slice(0, 50);
    }
    if (conn.server.capabilities.resources) {
      const resourcesResult = await sendJsonRpc(server.id, 'resources/list') as { resources?: McpResource[] };
      conn.server.resources = (resourcesResult?.resources || []);
    }
    if (conn.server.capabilities.prompts) {
      const promptsResult = await sendJsonRpc(server.id, 'prompts/list') as { prompts?: McpPrompt[] };
      conn.server.prompts = (promptsResult?.prompts || []);
    }

    logger.info('MCP_CLIENT', `Connected to server '${server.id}'`);
  } catch (err) {
    const conn = activeConnections.get(server.id);
    if (conn) {
      conn.connected = false;
      conn.server.status = 'error';
      conn.server.error = err instanceof Error ? err.message : String(err);
    }
    logger.error('MCP_CLIENT', `Failed to connect to server '${server.id}'`, { error: err instanceof Error ? err.message : String(err) });
    throw err;
  }
}

export async function disconnectFromServer(serverId: string): Promise<void> {
  const conn = activeConnections.get(serverId);
  if (!conn) return;

  try {
    await sendJsonRpc(serverId, 'notifications/disconnected');
  } catch {
  }

  if (conn.process) {
    try { conn.process.kill(); } catch {}
  }

  conn.connected = false;
  activeConnections.delete(serverId);
  logger.info('MCP_CLIENT', `Disconnected from server '${serverId}'`);
}

export async function callTool(
  serverId: string,
  toolName: string,
  toolArgs: Record<string, unknown>,
): Promise<McpCallResult> {
  const start = Date.now();
  try {
    const conn = activeConnections.get(serverId);
    if (!conn || !conn.connected) {
      throw new Error(`Not connected to server '${serverId}'`);
    }
    const result = await sendJsonRpc(serverId, 'tools/call', { name: toolName, arguments: toolArgs });
    const durationMs = Date.now() - start;
    return { success: true, content: result, serverId, toolName, durationMs };
  } catch (err) {
    const durationMs = Date.now() - start;
    const error = err instanceof Error ? err.message : String(err);
    logger.error('MCP_CLIENT', `Tool call '${toolName}' on '${serverId}' failed`, { error, durationMs });
    return { success: false, error, serverId, toolName, durationMs };
  }
}

export function isConnected(serverId: string): boolean {
  return activeConnections.get(serverId)?.connected ?? false;
}

export function getConnectedServers(): string[] {
  return Array.from(activeConnections.entries())
    .filter(([, conn]) => conn.connected)
    .map(([id]) => id);
}

export function getConnectionCount(): number {
  return getConnectedServers().length;
}

export async function disconnectAll(): Promise<void> {
  const ids = Array.from(activeConnections.keys());
  await Promise.allSettled(ids.map(id => disconnectFromServer(id)));
  logger.info('MCP_CLIENT', `Disconnected all ${ids.length} servers`);
}
