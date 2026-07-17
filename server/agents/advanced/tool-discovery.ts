import { randomUUID } from 'crypto';
import { z } from 'zod';
import type { Tool } from '../types';

// ─── Types (Zod) ────────────────────────────────────────────────
export const DiscoveredEndpointSchema = z.object({
  path: z.string(),
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']),
  summary: z.string().default(''),
  description: z.string().default(''),
  operationId: z.string().optional(),
  parameters: z.array(z.object({
    name: z.string(),
    in: z.enum(['query', 'path', 'header', 'cookie']),
    description: z.string().default(''),
    required: z.boolean().default(false),
    schema: z.record(z.string(), z.unknown()).default({}),
  })).default([]),
  requestBody: z.object({
    description: z.string().default(''),
    required: z.boolean().default(false),
    contentType: z.string().default('application/json'),
    schema: z.record(z.string(), z.unknown()).default({}),
  }).optional(),
  responses: z.record(z.string(), z.object({
    description: z.string().default(''),
  })).default({}),
  tags: z.array(z.string()).default([]),
});
export type DiscoveredEndpoint = z.infer<typeof DiscoveredEndpointSchema>;

export const DiscoveredToolSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  baseUrl: z.string(),
  path: z.string(),
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']),
  parameters: z.record(z.string(), z.unknown()),
  security: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  source: z.string(),
  discoveredAt: z.string(),
  tool: z.custom<Tool>(),
});
export type DiscoveredTool = z.infer<typeof DiscoveredToolSchema>;

export const ToolDiscoveryConfigSchema = z.object({
  baseUrl: z.string().url().optional(),
  headers: z.record(z.string(), z.string()).default({}),
  authHeader: z.string().optional(),
  authValue: z.string().optional(),
  timeoutMs: z.number().int().positive().default(10000),
  maxEndpoints: z.number().int().positive().default(100),
  generateExecuteFn: z.boolean().default(true),
});
export type ToolDiscoveryConfig = z.infer<typeof ToolDiscoveryConfigSchema>;

export const DiscoveryResultSchema = z.object({
  id: z.string(),
  source: z.string(),
  endpointsFound: z.number().int(),
  toolsGenerated: z.number().int(),
  errors: z.array(z.string()).default([]),
  startedAt: z.string(),
  completedAt: z.string(),
  durationMs: z.number(),
});
export type DiscoveryResult = z.infer<typeof DiscoveryResultSchema>;

export const ToolDiscoveryRecordSchema = z.object({
  id: z.string(),
  source: z.string(),
  config: ToolDiscoveryConfigSchema,
  result: DiscoveryResultSchema,
  createdAt: z.string(),
});
export type ToolDiscoveryRecord = z.infer<typeof ToolDiscoveryRecordSchema>;

// ─── Default config ─────────────────────────────────────────────
export const DEFAULT_DISCOVERY_CONFIG: ToolDiscoveryConfig = {
  headers: {},
  timeoutMs: 10000,
  maxEndpoints: 100,
  generateExecuteFn: true,
};

// ─── Engine ─────────────────────────────────────────────────────
const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;

function extractParametersFromPath(path: string): string[] {
  const params: string[] = [];
  const regex = /\{(\w+)\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(path)) !== null) {
    params.push(match[1]);
  }
  return params;
}

function operationIdToToolName(operationId: string | undefined, path: string, method: string): string {
  if (operationId) {
    return operationId
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      || `${method.toLowerCase()}_${path.replace(/[^a-zA-Z0-9]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '')}`;
  }
  const pathPart = path
    .split('/')
    .filter(s => s && !s.startsWith('{'))
    .map(s => s.replace(/[^a-zA-Z0-9]/g, ''))
    .filter(Boolean)
    .join('_');
  return `${method.toLowerCase()}_${pathPart || 'root'}`;
}

function buildJsonSchema(openApiSchema: Record<string, unknown>): Record<string, unknown> {
  const schema: Record<string, unknown> = {};
  if (openApiSchema.type) schema.type = openApiSchema.type;
  if (openApiSchema.properties) schema.properties = openApiSchema.properties;
  if (openApiSchema.items) schema.items = openApiSchema.items;
  if (openApiSchema.required) schema.required = openApiSchema.required;
  if (openApiSchema.description) schema.description = openApiSchema.description;
  if (openApiSchema.enum) schema.enum = openApiSchema.enum;
  if (openApiSchema.format) schema.format = openApiSchema.format;
  if (openApiSchema.pattern) schema.pattern = openApiSchema.pattern;
  if (openApiSchema.minimum !== undefined) schema.minimum = openApiSchema.minimum;
  if (openApiSchema.maximum !== undefined) schema.maximum = openApiSchema.maximum;
  return schema;
}

export class AutomaticToolDiscoverer {
  private discoveredTools = new Map<string, DiscoveredTool>();
  private discoveryRecords: ToolDiscoveryRecord[] = [];
  private maxRecords = 100;

  private generateId(): string {
    return randomUUID().slice(0, 8);
  }

  private buildParametersFromEndpoint(
    endpoint: DiscoveredEndpoint,
  ): Record<string, unknown> {
    const properties: Record<string, unknown> = {};
    const required: string[] = [];

    for (const param of endpoint.parameters) {
      properties[param.name] = {
        type: 'string',
        description: param.description || `Parameter: ${param.name}`,
        in: param.in,
        ...(Object.keys(param.schema).length > 0 ? { schema: param.schema } : {}),
      };
      if (param.required) required.push(param.name);
    }

    if (endpoint.requestBody) {
      properties['requestBody'] = {
        type: 'object',
        description: endpoint.requestBody.description || 'Request body',
        properties: endpoint.requestBody.schema.properties || {},
      };
      if (endpoint.requestBody.required) required.push('requestBody');
    }

    return {
      type: 'object',
      properties,
      ...(required.length > 0 ? { required } : {}),
    };
  }

  private createExecuteFn(
    baseUrl: string,
    endpoint: DiscoveredEndpoint,
    config: ToolDiscoveryConfig,
  ): (args: Record<string, unknown>) => Promise<unknown> {
    return async (args: Record<string, unknown>) => {
      let url = `${baseUrl.replace(/\/$/, '')}${endpoint.path}`;

      const pathParams = extractParametersFromPath(endpoint.path);
      for (const pp of pathParams) {
        if (args[pp] !== undefined) {
          url = url.replace(`{${pp}}`, encodeURIComponent(String(args[pp])));
        }
      }

      const queryParams = endpoint.parameters.filter(p => p.in === 'query' && args[p.name] !== undefined);
      if (queryParams.length > 0) {
        const qs = queryParams
          .map(p => `${encodeURIComponent(p.name)}=${encodeURIComponent(String(args[p.name]))}`)
          .join('&');
        url += `?${qs}`;
      }

      const headers: Record<string, string> = { ...config.headers };
      for (const param of endpoint.parameters.filter(p => p.in === 'header')) {
        if (args[param.name] !== undefined) {
          headers[param.name] = String(args[param.name]);
        }
      }
      if (config.authHeader && config.authValue) {
        headers[config.authHeader] = config.authValue;
      }
      if (endpoint.requestBody && !headers['Content-Type']) {
        headers['Content-Type'] = endpoint.requestBody.contentType || 'application/json';
      }

      const fetchOptions: RequestInit = {
        method: endpoint.method,
        headers,
        signal: AbortSignal.timeout(config.timeoutMs),
      };

      if (endpoint.requestBody && args['requestBody'] !== undefined) {
        fetchOptions.body = JSON.stringify(args['requestBody']);
      }

      const response = await fetch(url, fetchOptions);
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        return { status: response.status, data: await response.json() };
      }
      return { status: response.status, text: await response.text() };
    };
  }

  parseOpenApiSpec(spec: Record<string, unknown>): DiscoveredEndpoint[] {
    const endpoints: DiscoveredEndpoint[] = [];
    const paths = spec.paths as Record<string, unknown> | undefined;
    if (!paths) return endpoints;

    for (const [path, pathItem] of Object.entries(paths)) {
      if (!pathItem || typeof pathItem !== 'object') continue;
      const item = pathItem as Record<string, unknown>;

      for (const method of HTTP_METHODS) {
        const raw = item[method.toLowerCase()];
        if (!raw || typeof raw !== 'object') continue;
        const operation = raw as Record<string, unknown>;

        const rawParams = (operation.parameters as Record<string, unknown>[]) || [];
        const parameters = rawParams.map(p => ({
          name: String(p.name || ''),
          in: (p.in as DiscoveredEndpoint['parameters'][0]['in']) || 'query',
          description: String(p.description || ''),
          required: Boolean(p.required),
          schema: p.schema ? buildJsonSchema(p.schema as Record<string, unknown>) : {},
        }));

        const pathParams = extractParametersFromPath(path);
        for (const pp of pathParams) {
          if (!parameters.find(p => p.name === pp)) {
            parameters.push({ name: pp, in: 'path', description: `Path parameter: ${pp}`, required: true, schema: {} });
          }
        }

        const rawRequestBody = operation.requestBody as Record<string, unknown> | undefined;
        let requestBody: DiscoveredEndpoint['requestBody'] | undefined;
        if (rawRequestBody) {
          const content = rawRequestBody.content as Record<string, unknown> | undefined;
          const firstContentType = content ? Object.keys(content)[0] : undefined;
          const contentSchema = firstContentType && content
            ? (content[firstContentType] as Record<string, unknown> | undefined)?.schema as Record<string, unknown> | undefined
            : undefined;

          requestBody = {
            description: String(rawRequestBody.description || ''),
            required: Boolean(rawRequestBody.required),
            contentType: firstContentType || 'application/json',
            schema: contentSchema ? buildJsonSchema(contentSchema) : {},
          };
        }

        endpoints.push({
          path,
          method: method.toUpperCase() as DiscoveredEndpoint['method'],
          summary: String(operation.summary || operation.description || ''),
          description: String(operation.description || ''),
          operationId: operation.operationId as string | undefined,
          parameters,
          requestBody,
          responses: operation.responses
            ? Object.fromEntries(
                Object.entries(operation.responses as Record<string, unknown>).map(([code, resp]) => [
                  code,
                  { description: String((resp as Record<string, unknown>)?.description || '') },
                ]),
              )
            : {},
          tags: (operation.tags as string[]) || [],
        });
      }
    }

    return endpoints;
  }

  async discoverFromUrl(
    sourceUrl: string,
    rawConfig?: Partial<ToolDiscoveryConfig>,
  ): Promise<DiscoveryResult> {
    const startedAt = new Date().toISOString();
    const errors: string[] = [];
    const config = ToolDiscoveryConfigSchema.parse({ ...DEFAULT_DISCOVERY_CONFIG, ...rawConfig });

    let spec: Record<string, unknown>;
    try {
      const response = await fetch(sourceUrl, {
        headers: {
          Accept: 'application/json, application/yaml, text/yaml',
          ...(config.authHeader && config.authValue ? { [config.authHeader]: config.authValue } : {}),
          ...config.headers,
        },
        signal: AbortSignal.timeout(config.timeoutMs),
      });
      if (!response.ok) {
        errors.push(`HTTP ${response.status}: ${response.statusText}`);
        return this.makeErrorResult(sourceUrl, errors, startedAt);
      }
      spec = await response.json();
    } catch (err) {
      errors.push(`Fetch failed: ${err instanceof Error ? err.message : String(err)}`);
      return this.makeErrorResult(sourceUrl, errors, startedAt);
    }

    return this.processSpec(sourceUrl, spec, config, errors, startedAt);
  }

  discoverFromSpec(
    spec: Record<string, unknown>,
    source: string,
    config?: Partial<ToolDiscoveryConfig>,
  ): DiscoveryResult {
    const startedAt = new Date().toISOString();
    const mergedConfig = ToolDiscoveryConfigSchema.parse({ ...DEFAULT_DISCOVERY_CONFIG, ...config });
    return this.processSpec(source, spec, mergedConfig, [], startedAt);
  }

  private makeErrorResult(source: string, errors: string[], startedAt: string): DiscoveryResult {
    const completedAt = new Date().toISOString();
    return DiscoveryResultSchema.parse({
      id: this.generateId(),
      source,
      endpointsFound: 0,
      toolsGenerated: 0,
      errors,
      startedAt,
      completedAt,
      durationMs: new Date(completedAt).getTime() - new Date(startedAt).getTime(),
    });
  }

  private processSpec(
    source: string,
    spec: Record<string, unknown>,
    config: ToolDiscoveryConfig,
    errors: string[],
    startedAt: string,
  ): DiscoveryResult {
    const endpoints = this.parseOpenApiSpec(spec);
    const baseUrl = config.baseUrl || this.extractBaseUrl(spec) || source;
    let toolsGenerated = 0;

    for (const endpoint of endpoints) {
      if (toolsGenerated >= config.maxEndpoints) {
        errors.push(`Hit max endpoints limit (${config.maxEndpoints})`);
        break;
      }
      if (this.discoveredTools.has(endpoint.operationId || operationIdToToolName(endpoint.operationId, endpoint.path, endpoint.method))) {
        continue;
      }

      const rawName = endpoint.operationId || operationIdToToolName(endpoint.operationId, endpoint.path, endpoint.method);
      const toolName = rawName.replace(/[^a-zA-Z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
      const parameters = this.buildParametersFromEndpoint(endpoint);

      const tool: Tool = {
        name: toolName,
        description: endpoint.summary || endpoint.description || `${endpoint.method} ${endpoint.path}`,
        parameters,
        execute: config.generateExecuteFn
          ? this.createExecuteFn(baseUrl, endpoint, config)
          : async () => ({ error: 'Execute function disabled by config' }),
      };

      const discoveredTool: DiscoveredTool = {
        name: toolName,
        description: tool.description,
        baseUrl,
        path: endpoint.path,
        method: endpoint.method,
        parameters,
        security: this.extractSecurity(spec, endpoint),
        tags: endpoint.tags,
        source,
        discoveredAt: startedAt,
        tool,
      };

      this.discoveredTools.set(toolName, discoveredTool);
      toolsGenerated++;
    }

    const completedAt = new Date().toISOString();
    const result = DiscoveryResultSchema.parse({
      id: this.generateId(),
      source,
      endpointsFound: endpoints.length,
      toolsGenerated,
      errors,
      startedAt,
      completedAt,
      durationMs: new Date(completedAt).getTime() - new Date(startedAt).getTime(),
    });

    this.discoveryRecords.push({
      id: result.id,
      source,
      config,
      result,
      createdAt: completedAt,
    });
    if (this.discoveryRecords.length > this.maxRecords) {
      this.discoveryRecords = this.discoveryRecords.slice(this.discoveryRecords.length - this.maxRecords);
    }

    return result;
  }

  private extractBaseUrl(spec: Record<string, unknown>): string | undefined {
    if (spec.servers && Array.isArray(spec.servers) && spec.servers.length > 0) {
      return String((spec.servers[0] as Record<string, unknown>)?.url || '');
    }
    if (spec.host) {
      const scheme = (spec.schemes as string[])?.[0] || 'https';
      const basePath = String(spec.basePath || '');
      return `${scheme}://${spec.host}${basePath}`;
    }
    return undefined;
  }

  private extractSecurity(spec: Record<string, unknown>, endpoint: DiscoveredEndpoint): string[] {
    const security: string[] = [];
    const securitySchemes = (spec.components as Record<string, unknown>)?.['securitySchemes'] as Record<string, unknown> | undefined;
    if (securitySchemes) {
      for (const [name, scheme] of Object.entries(securitySchemes)) {
        const s = scheme as Record<string, unknown>;
        security.push(`${s.type || 'unknown'}:${name}`);
      }
    }
    return security;
  }

  getDiscoveredTools(): DiscoveredTool[] {
    return Array.from(this.discoveredTools.values());
  }

  getDiscoveredTool(name: string): DiscoveredTool | undefined {
    return this.discoveredTools.get(name);
  }

  getToolDefinitions(): Tool[] {
    return Array.from(this.discoveredTools.values()).map(dt => dt.tool);
  }

  getToolDefinition(name: string): Tool | undefined {
    return this.discoveredTools.get(name)?.tool;
  }

  removeDiscoveredTool(name: string): boolean {
    return this.discoveredTools.delete(name);
  }

  clear(): void {
    this.discoveredTools.clear();
    this.discoveryRecords = [];
  }

  getDiscoveryRecords(): ToolDiscoveryRecord[] {
    return [...this.discoveryRecords];
  }

  getDiscoveryRecord(id: string): ToolDiscoveryRecord | undefined {
    return this.discoveryRecords.find(r => r.id === id);
  }

  getStats(): { totalTools: number; totalDiscoveries: number; sources: string[] } {
    const sources = new Set(this.discoveryRecords.map(r => r.source));
    return {
      totalTools: this.discoveredTools.size,
      totalDiscoveries: this.discoveryRecords.length,
      sources: Array.from(sources),
    };
  }
}

export const automaticToolDiscoverer = new AutomaticToolDiscoverer();
