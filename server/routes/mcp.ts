import { Hono } from 'hono';
import { createHandler, validateBody, paginationParams } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';
import { getMcpConfig, updateMcpConfig, getMcpPermissionsConfig, updateMcpPermissionsConfig, addServer, removeServer, updateServer } from '../mcp/store';
import { getAuditLog, clearAuditLog, getPermissionsHealth, setAgentPermission, removeAgentPermission, getAgentPermission } from '../mcp/permissions';
import { executeToolCall, getLocalTools, getServerStatus, registerLocalTool } from '../mcp/server';
import { connectServer, disconnectServer, getRegistryHealth, discoverServers } from '../mcp/registry';
import { McpCallRequestSchema, McpRegisteredServerSchema, AgentPermissionSchema, McpConfigSchema, McpPermissionsConfigSchema } from '../mcp/types';

const app = new Hono();

app.get('/', createHandler((c) => {
  return c.json(getMcpConfig());
}));

app.put('/', createHandler(async (c) => {
  const body = await validateBody(c, McpConfigSchema.partial());
  return c.json(updateMcpConfig(body));
}));

app.get('/servers', createHandler((c) => {
  const config = getMcpConfig();
  return c.json({ servers: config.servers, total: config.servers.length });
}));

app.get('/servers/:id', createHandler((c) => {
  const id = c.req.param('id')!;
  const config = getMcpConfig();
  const server = config.servers.find(s => s.id === id);
  if (!server) throw ApiError.notFound('MCP Server', id);
  return c.json(server);
}));

app.post('/servers', createHandler(async (c) => {
  const data = await validateBody(c, McpRegisteredServerSchema);
  const config = addServer(data);
  try {
    await connectServer(data);
  } catch (err) {
  }
  return c.json(config, 201);
}));

app.put('/servers/:id', createHandler(async (c) => {
  const id = c.req.param('id')!;
  const body = await validateBody(c, McpRegisteredServerSchema.partial());
  const config = updateServer(id, body);
  return c.json(config);
}));

app.delete('/servers/:id', createHandler(async (c) => {
  const id = c.req.param('id')!;
  await disconnectServer(id);
  const config = removeServer(id);
  return c.json(config);
}));

app.post('/servers/:id/connect', createHandler(async (c) => {
  const id = c.req.param('id')!;
  const config = getMcpConfig();
  const server = config.servers.find(s => s.id === id);
  if (!server) throw ApiError.notFound('MCP Server', id);
  try {
    await connectServer(server);
    return c.json({ success: true, serverId: id });
  } catch (err) {
    return c.json({ success: false, serverId: id, error: err instanceof Error ? err.message : String(err) });
  }
}));

app.post('/servers/:id/disconnect', createHandler(async (c) => {
  const id = c.req.param('id')!;
  await disconnectServer(id);
  return c.json({ success: true, serverId: id });
}));

app.post('/call', createHandler(async (c) => {
  const data = await validateBody(c, McpCallRequestSchema);
  const result = await executeToolCall({
    agentId: data.agentId,
    serverId: data.serverId,
    toolName: data.toolName,
    toolArgs: data.arguments,
  });
  return c.json(result);
}));

app.get('/permissions', createHandler((c) => {
  return c.json(getMcpPermissionsConfig());
}));

app.put('/permissions', createHandler(async (c) => {
  const body = await validateBody(c, McpPermissionsConfigSchema.partial());
  return c.json(updateMcpPermissionsConfig(body));
}));

app.get('/permissions/:agentId', createHandler((c) => {
  const agentId = c.req.param('agentId')!;
  return c.json(getAgentPermission(agentId));
}));

app.put('/permissions/:agentId', createHandler(async (c) => {
  const agentId = c.req.param('agentId')!;
  const body = await validateBody(c, AgentPermissionSchema.partial());
  return c.json(setAgentPermission(agentId, body));
}));

app.delete('/permissions/:agentId', createHandler(async (c) => {
  const agentId = c.req.param('agentId')!;
  const ok = removeAgentPermission(agentId);
  if (!ok) throw ApiError.notFound('Permission', agentId);
  return c.json({ success: true });
}));

app.get('/tools', createHandler((c) => {
  return c.json({ localTools: getLocalTools(), connectedServers: [] });
}));

app.get('/audit', createHandler((c) => {
  const { limit } = paginationParams(c, 100, 1000);
  return c.json({ entries: getAuditLog(limit), total: getAuditLog(1000).length });
}));

app.delete('/audit', createHandler((c) => {
  clearAuditLog();
  return c.json({ success: true });
}));

app.post('/discover', createHandler(async (c) => {
  await discoverServers();
  return c.json({ success: true });
}));

app.get('/health', createHandler((c) => {
  return c.json({
    config: getMcpConfig(),
    permissions: getPermissionsHealth(),
    registry: getRegistryHealth(),
    server: { connected: getServerStatus() },
  });
}));

export default app;
