import { logger } from '../observability/logger';
import { registerLocalTool, registerToolHandler, unregisterLocalTool } from '../mcp/server';
import type { SaaSAuthConfig, SaaSConnector, CreateSaaSConnectorInput, SaaSToolDefinition, SaaSAdapterMetadata, GatewayStats, RateLimitConfig } from './types';
import { DEFAULT_RATE_LIMIT } from './types';

// ── Sliding Window Rate Limiter ──

class SlidingWindowRateLimiter {
  private windows = new Map<string, number[]>();

  check(connectorId: string, config: RateLimitConfig): boolean {
    const now = Date.now();
    const window = this.windows.get(connectorId) || [];
    const cutoff = now - 60000;
    const recent = window.filter(t => t > cutoff);
    if (recent.length >= config.maxRequestsPerMinute) return false;
    recent.push(now);
    this.windows.set(connectorId, recent);
    return true;
  }

  reset(connectorId: string): void {
    this.windows.delete(connectorId);
  }
}

// ── OAuth2 Token Manager ──

class OAuth2TokenManager {
  private refreshInProgress = new Map<string, Promise<boolean>>();

  async ensureValidToken(auth: SaaSAuthConfig): Promise<SaaSAuthConfig> {
    if (auth.type !== 'oauth2') return auth;
    if (!auth.expiresAt || Date.now() < auth.expiresAt - 60000) return auth;

    const pending = this.refreshInProgress.get(auth.clientId);
    if (pending) {
      await pending;
      return auth;
    }

    const refreshPromise = this.doRefresh(auth);
    this.refreshInProgress.set(auth.clientId, refreshPromise);
    try {
      await refreshPromise;
    } finally {
      this.refreshInProgress.delete(auth.clientId);
    }
    return auth;
  }

  private async doRefresh(auth: SaaSAuthConfig & { type: 'oauth2' }): Promise<boolean> {
    try {
      const params = new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: auth.refreshToken || '',
        client_id: auth.clientId,
        client_secret: auth.clientSecret,
      });
      const resp = await fetch(auth.tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params,
      });
      if (!resp.ok) {
        logger.error('SAAS-BRIDGE', `OAuth2 refresh failed for ${auth.clientId}: ${resp.status}`);
        return false;
      }
      const data = await resp.json() as Record<string, any>;
      auth.accessToken = data.access_token;
      if (data.refresh_token) auth.refreshToken = data.refresh_token;
      if (data.expires_in) auth.expiresAt = Date.now() + (data.expires_in as number) * 1000;
      return true;
    } catch (err: any) {
      logger.error('SAAS-BRIDGE', `OAuth2 refresh error: ${err?.message}`);
      return false;
    }
  }
}

// ── SaaS Adapter Interface ──

export interface SaaSAdapter {
  readonly metadata: SaaSAdapterMetadata;

  connect(auth: SaaSAuthConfig): Promise<void>;
  disconnect(): Promise<void>;
  isConnected(): boolean;
  executeTool(toolName: string, args: Record<string, unknown>): Promise<{
    success: boolean;
    content?: unknown;
    error?: string;
  }>;
}

// ── SaaS Gateway Engine ──

export class SaaSGateway {
  private adapters = new Map<string, SaaSAdapter>();
  private connectors = new Map<string, SaaSConnector>();
  private rateLimiter = new SlidingWindowRateLimiter();
  private tokenManager = new OAuth2TokenManager();
  private startTime = Date.now();
  private callStats = { total: 0, failed: 0, succeeded: 0 };

  // ── Adapter Registry ──

  registerAdapter(adapter: SaaSAdapter): void {
    this.adapters.set(adapter.metadata.id, adapter);
    logger.info('SAAS-BRIDGE', `Registered adapter: ${adapter.metadata.id} (${adapter.metadata.name})`);
  }

  unregisterAdapter(adapterId: string): boolean {
    const removed = this.adapters.delete(adapterId);
    if (removed) logger.info('SAAS-BRIDGE', `Unregistered adapter: ${adapterId}`);
    return removed;
  }

  getAdapter(adapterId: string): SaaSAdapter | undefined {
    return this.adapters.get(adapterId);
  }

  listAdapters(): SaaSAdapterMetadata[] {
    return Array.from(this.adapters.values()).map(a => a.metadata);
  }

  // ── Connector Lifecycle ──

  async createConnector(input: CreateSaaSConnectorInput): Promise<SaaSConnector> {
    const adapter = this.adapters.get(input.adapterType);
    if (!adapter) throw new Error(`Unknown adapter type: ${input.adapterType}`);

    const connector = {
      ...input,
      id: crypto.randomUUID(),
      status: 'disconnected' as const,
      enabled: input.enabled ?? true,
      metadata: input.metadata ?? {},
      createdAt: Date.now(),
      updatedAt: Date.now(),
      rateLimit: input.rateLimit || DEFAULT_RATE_LIMIT,
    } as SaaSConnector;
    this.connectors.set(connector.id, connector);
    logger.info('SAAS-BRIDGE', `Created connector: ${connector.id} (${connector.name})`);
    return connector;
  }

  getConnector(id: string): SaaSConnector | undefined {
    return this.connectors.get(id);
  }

  listConnectors(adapterType?: string): SaaSConnector[] {
    const all = Array.from(this.connectors.values());
    return adapterType ? all.filter(c => c.adapterType === adapterType) : all;
  }

  updateConnector(id: string, updates: Partial<Omit<SaaSConnector, 'id' | 'createdAt'>>): SaaSConnector {
    const existing = this.connectors.get(id);
    if (!existing) throw new Error(`Connector not found: ${id}`);
    const now = Date.now();
    const updatedAt = now > existing.updatedAt ? now : existing.updatedAt + 1;
    const updated = { ...existing, ...updates, updatedAt };
    this.connectors.set(id, updated);
    return updated;
  }

  deleteConnector(id: string): boolean {
    const connector = this.connectors.get(id);
    if (!connector) return false;
    if (connector.status === 'connected') {
      const adapter = this.adapters.get(connector.adapterType);
      if (adapter) adapter.disconnect().catch(() => {});
    }
    this.unregisterConnectorTools(connector);
    this.rateLimiter.reset(id);
    this.connectors.delete(id);
    logger.info('SAAS-BRIDGE', `Deleted connector: ${id}`);
    return true;
  }

  // ── Connect / Disconnect ──

  async connectConnector(id: string): Promise<SaaSConnector> {
    const connector = this.connectors.get(id);
    if (!connector) throw new Error(`Connector not found: ${id}`);

    const adapter = this.adapters.get(connector.adapterType);
    if (!adapter) throw new Error(`Unknown adapter type: ${connector.adapterType}`);

    try {
      await adapter.connect(connector.auth);
      const updated = this.updateConnector(id, {
        status: 'connected',
        connectedAt: Date.now(),
        lastUsedAt: Date.now(),
        error: undefined,
      });
      this.registerConnectorTools(connector, adapter);
      logger.info('SAAS-BRIDGE', `Connected connector: ${connector.name}`);
      return updated;
    } catch (err: any) {
      this.updateConnector(id, { status: 'error', error: err?.message || 'Connection failed' });
      throw err;
    }
  }

  async disconnectConnector(id: string): Promise<SaaSConnector> {
    const connector = this.connectors.get(id);
    if (!connector) throw new Error(`Connector not found: ${id}`);
    if (connector.status !== 'connected') return connector;

    const adapter = this.adapters.get(connector.adapterType);
    if (adapter) {
      try { await adapter.disconnect(); } catch { /* ignore */ }
    }
    this.unregisterConnectorTools(connector);
    const updated = this.updateConnector(id, { status: 'disconnected' });
    logger.info('SAAS-BRIDGE', `Disconnected connector: ${connector.name}`);
    return updated;
  }

  // ── Tool Execution ──

  async callTool(connectorId: string, toolName: string, args: Record<string, unknown>): Promise<{
    success: boolean;
    content?: unknown;
    error?: string;
    durationMs: number;
  }> {
    const start = Date.now();
    const connector = this.connectors.get(connectorId);
    if (!connector) {
      this.callStats.total++;
      this.callStats.failed++;
      return { success: false, error: `Connector not found: ${connectorId}`, durationMs: 0 };
    }
    if (connector.status !== 'connected') {
      this.callStats.total++;
      this.callStats.failed++;
      return { success: false, error: `Connector ${connector.name} is not connected`, durationMs: 0 };
    }
    if (!connector.enabled) {
      this.callStats.total++;
      this.callStats.failed++;
      return { success: false, error: `Connector ${connector.name} is disabled`, durationMs: 0 };
    }

    if (!this.rateLimiter.check(connectorId, connector.rateLimit)) {
      this.callStats.total++;
      this.callStats.failed++;
      return { success: false, error: 'Rate limit exceeded', durationMs: 0 };
    }

    const adapter = this.adapters.get(connector.adapterType);
    if (!adapter) {
      this.callStats.total++;
      this.callStats.failed++;
      return { success: false, error: `Adapter not found: ${connector.adapterType}`, durationMs: 0 };
    }

    try {
      const refreshedAuth = await this.tokenManager.ensureValidToken(connector.auth);
      if (refreshedAuth !== connector.auth) {
        this.updateConnector(connectorId, { auth: refreshedAuth });
      }

      const result = await adapter.executeTool(toolName, args);
      this.updateConnector(connectorId, { lastUsedAt: Date.now() });
      this.callStats.total++;
      if (result.success) this.callStats.succeeded++;
      else this.callStats.failed++;
      return { ...result, durationMs: Date.now() - start };
    } catch (err: any) {
      this.callStats.total++;
      this.callStats.failed++;
      return { success: false, error: err?.message || 'Tool execution failed', durationMs: Date.now() - start };
    }
  }

  // ── Rate Limiter Management ──

  resetRateLimits(connectorId: string): void {
    this.rateLimiter.reset(connectorId);
  }

  // ── Tool Discovery ──

  listAvailableTools(connectorId?: string): SaaSToolDefinition[] {
    if (connectorId) {
      const connector = this.connectors.get(connectorId);
      if (!connector) return [];
      const adapter = this.adapters.get(connector.adapterType);
      return adapter ? [...adapter.metadata.tools] : [];
    }
    const tools = new Map<string, SaaSToolDefinition>();
    for (const adapter of this.adapters.values()) {
      for (const tool of adapter.metadata.tools) {
        if (!tools.has(tool.name)) tools.set(tool.name, tool);
      }
    }
    return Array.from(tools.values());
  }

  // ── MCP Tool Registration ──

  private registerConnectorTools(connector: SaaSConnector, adapter: SaaSAdapter): void {
    for (const tool of adapter.metadata.tools) {
      const mcpToolName = `${connector.adapterType}_${tool.name}`;
      registerLocalTool({
        name: mcpToolName,
        description: `[${connector.name}] ${tool.description}`,
        inputSchema: tool.inputSchema,
      });
      registerToolHandler(mcpToolName, async (args) => {
        return this.callTool(connector.id, tool.name, args);
      });
    }
  }

  private unregisterConnectorTools(connector: SaaSConnector): void {
    const adapter = this.adapters.get(connector.adapterType);
    if (!adapter) return;
    for (const tool of adapter.metadata.tools) {
      const mcpToolName = `${connector.adapterType}_${tool.name}`;
      unregisterLocalTool(mcpToolName);
    }
  }

  // ── Stats ──

  getStats(): GatewayStats {
    const all = this.listConnectors();
    return {
      totalConnectors: all.length,
      connectedConnectors: all.filter(c => c.status === 'connected').length,
      totalAdapters: this.adapters.size,
      toolsAvailable: this.listAvailableTools().length,
      callsTotal: this.callStats.total,
      callsFailed: this.callStats.failed,
      callsSucceeded: this.callStats.succeeded,
      uptimeMs: Date.now() - this.startTime,
    };
  }

  getHealth(): { ok: boolean; connectedAdapters: string[]; connectorCount: number } {
    return {
      ok: this.adapters.size > 0,
      connectedAdapters: Array.from(this.adapters.keys()),
      connectorCount: this.connectors.size,
    };
  }
}

export const saasGateway = new SaaSGateway();
