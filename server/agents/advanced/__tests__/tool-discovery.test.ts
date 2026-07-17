import { describe, it, expect, beforeEach } from 'bun:test';
import {
  AutomaticToolDiscoverer,
  ToolDiscoveryConfigSchema,
  DiscoveredEndpointSchema,
  DiscoveredToolSchema,
  DiscoveryResultSchema,
} from '../tool-discovery';

const MOCK_SPEC = {
  openapi: '3.0.3',
  info: { title: 'Test API', version: '1.0.0' },
  servers: [{ url: 'https://api.example.com/v1' }],
  paths: {
    '/users': {
      get: {
        operationId: 'listUsers',
        summary: 'List all users',
        tags: ['users'],
        parameters: [
          { name: 'limit', in: 'query', description: 'Max results', required: false, schema: { type: 'integer' } },
          { name: 'offset', in: 'query', description: 'Pagination offset', required: false, schema: { type: 'integer' } },
        ],
        responses: { '200': { description: 'User list' } },
      },
      post: {
        operationId: 'createUser',
        summary: 'Create a new user',
        tags: ['users'],
        requestBody: {
          description: 'User data',
          required: true,
          content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string' }, email: { type: 'string' } }, required: ['name', 'email'] } } },
        },
        responses: { '201': { description: 'Created' } },
      },
    },
    '/users/{userId}': {
      get: {
        operationId: 'getUser',
        summary: 'Get a user by ID',
        tags: ['users'],
        parameters: [
          { name: 'userId', in: 'path', description: 'User ID', required: true, schema: { type: 'string' } },
        ],
        responses: { '200': { description: 'User data' } },
      },
      delete: {
        operationId: 'deleteUser',
        summary: 'Delete a user',
        tags: ['users'],
        parameters: [
          { name: 'userId', in: 'path', description: 'User ID', required: true, schema: { type: 'string' } },
        ],
        responses: { '204': { description: 'Deleted' } },
      },
    },
    '/health': {
      get: {
        summary: 'Health check endpoint',
        responses: { '200': { description: 'OK' } },
        tags: ['system'],
      },
    },
  },
  components: {
    securitySchemes: {
      ApiKey: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
    },
  },
};

describe('ToolDiscoveryConfigSchema', () => {
  it('parses valid config with defaults', () => {
    const cfg = ToolDiscoveryConfigSchema.parse({});
    expect(cfg.timeoutMs).toBe(10000);
    expect(cfg.maxEndpoints).toBe(100);
    expect(cfg.generateExecuteFn).toBe(true);
  });

  it('accepts custom config', () => {
    const cfg = ToolDiscoveryConfigSchema.parse({ timeoutMs: 5000, maxEndpoints: 20, baseUrl: 'https://custom.api' });
    expect(cfg.timeoutMs).toBe(5000);
    expect(cfg.maxEndpoints).toBe(20);
    expect(cfg.baseUrl).toBe('https://custom.api');
  });
});

describe('AutomaticToolDiscoverer — parseOpenApiSpec', () => {
  let discoverer: AutomaticToolDiscoverer;

  beforeEach(() => {
    discoverer = new AutomaticToolDiscoverer();
  });

  it('parses endpoints from OpenAPI spec', () => {
    const endpoints = discoverer.parseOpenApiSpec(MOCK_SPEC);
    expect(endpoints.length).toBe(5);
    expect(endpoints.filter(e => e.method === 'GET').length).toBe(3);
    expect(endpoints.filter(e => e.method === 'POST').length).toBe(1);
    expect(endpoints.filter(e => e.method === 'DELETE').length).toBe(1);
  });

  it('extracts query parameters', () => {
    const endpoints = discoverer.parseOpenApiSpec(MOCK_SPEC);
    const listUsers = endpoints.find(e => e.operationId === 'listUsers')!;
    expect(listUsers).toBeDefined();
    expect(listUsers.parameters.length).toBe(2);
    expect(listUsers.parameters[0].name).toBe('limit');
    expect(listUsers.parameters[0].in).toBe('query');
    expect(listUsers.parameters[1].name).toBe('offset');
  });

  it('extracts path parameters', () => {
    const endpoints = discoverer.parseOpenApiSpec(MOCK_SPEC);
    const getUser = endpoints.find(e => e.operationId === 'getUser')!;
    expect(getUser).toBeDefined();
    expect(getUser.parameters[0].name).toBe('userId');
    expect(getUser.parameters[0].in).toBe('path');
    expect(getUser.parameters[0].required).toBe(true);
  });

  it('extracts request body schemas', () => {
    const endpoints = discoverer.parseOpenApiSpec(MOCK_SPEC);
    const createUser = endpoints.find(e => e.operationId === 'createUser')!;
    expect(createUser).toBeDefined();
    expect(createUser.requestBody).toBeDefined();
    expect(createUser.requestBody!.required).toBe(true);
    expect(createUser.requestBody!.contentType).toBe('application/json');
  });

  it('handles operations without operationId', () => {
    const endpoints = discoverer.parseOpenApiSpec(MOCK_SPEC);
    const health = endpoints.find(e => e.path === '/health' && e.method === 'GET')!;
    expect(health).toBeDefined();
    expect(health.operationId).toBeUndefined();
  });

  it('extracts tags from operations', () => {
    const endpoints = discoverer.parseOpenApiSpec(MOCK_SPEC);
    const listUsers = endpoints.find(e => e.operationId === 'listUsers')!;
    expect(listUsers.tags).toEqual(['users']);
  });

  it('returns empty array for spec with no paths', () => {
    const endpoints = discoverer.parseOpenApiSpec({ openapi: '3.0.0', info: { title: 'Empty' } });
    expect(endpoints.length).toBe(0);
  });
});

describe('AutomaticToolDiscoverer — discoverFromSpec', () => {
  let discoverer: AutomaticToolDiscoverer;

  beforeEach(() => {
    discoverer = new AutomaticToolDiscoverer();
  });

  it('discovers tools from inline spec', () => {
    const result = discoverer.discoverFromSpec(MOCK_SPEC, 'test-source');
    expect(DiscoveryResultSchema.safeParse(result).success).toBe(true);
    expect(result.endpointsFound).toBe(5);
    expect(result.toolsGenerated).toBe(5);
    expect(result.errors.length).toBe(0);
  });

  it('generates tool definitions with execute functions', () => {
    discoverer.discoverFromSpec(MOCK_SPEC, 'test-source');
    const tools = discoverer.getToolDefinitions();
    expect(tools.length).toBe(5);
    const listUsers = tools.find(t => t.name === 'listUsers')!;
    expect(listUsers).toBeDefined();
    expect(listUsers.description).toBe('List all users');
    expect(typeof listUsers.execute).toBe('function');
  });

  it('generates tool name from operationId', () => {
    discoverer.discoverFromSpec(MOCK_SPEC, 'test-source');
    const tool = discoverer.getDiscoveredTool('listUsers');
    expect(tool).toBeDefined();
    expect(tool!.name).toBe('listUsers');
  });

  it('generates tool name from path when no operationId', () => {
    discoverer.discoverFromSpec(MOCK_SPEC, 'test-source');
    const tools = discoverer.getDiscoveredTools();
    const healthTool = tools.find(t => t.path === '/health');
    expect(healthTool).toBeDefined();
    expect(healthTool!.name).toContain('health');
  });

  it('builds parameters with path params from URL pattern', () => {
    discoverer.discoverFromSpec(MOCK_SPEC, 'test-source');
    const getUser = discoverer.getDiscoveredTool('getUser')!;
    expect(getUser).toBeDefined();
    expect(getUser.path).toBe('/users/{userId}');
  });

  it('respects maxEndpoints limit', () => {
    const limited = new AutomaticToolDiscoverer();
    const result = limited.discoverFromSpec(MOCK_SPEC, 'test-source', { maxEndpoints: 2 });
    expect(result.toolsGenerated).toBe(2);
    expect(result.errors.some(e => e.includes('max endpoints'))).toBe(true);
  });

  it('skips duplicate tools', () => {
    discoverer.discoverFromSpec(MOCK_SPEC, 'source-1');
    const result = discoverer.discoverFromSpec(MOCK_SPEC, 'source-2');
    expect(result.toolsGenerated).toBe(0);
  });

  it('records discovery history', () => {
    discoverer.discoverFromSpec(MOCK_SPEC, 'test-source');
    const records = discoverer.getDiscoveryRecords();
    expect(records.length).toBe(1);
    expect(records[0].source).toBe('test-source');
    expect(records[0].result.endpointsFound).toBe(5);
  });
});

describe('AutomaticToolDiscoverer — tool management', () => {
  let discoverer: AutomaticToolDiscoverer;

  beforeEach(() => {
    discoverer = new AutomaticToolDiscoverer();
    discoverer.discoverFromSpec(MOCK_SPEC, 'test-source');
  });

  it('getDiscoveredTools returns all tools', () => {
    const tools = discoverer.getDiscoveredTools();
    expect(tools.length).toBe(5);
  });

  it('getDiscoveredTool returns specific tool', () => {
    const tool = discoverer.getDiscoveredTool('listUsers');
    expect(tool).toBeDefined();
    expect(tool!.method).toBe('GET');
    expect(tool!.path).toBe('/users');
  });

  it('getDiscoveredTool returns undefined for unknown', () => {
    expect(discoverer.getDiscoveredTool('nonexistent')).toBeUndefined();
  });

  it('getToolDefinitions returns Tool[]', () => {
    const defs = discoverer.getToolDefinitions();
    expect(defs.length).toBe(5);
    expect(defs[0].name).toBeDefined();
    expect(typeof defs[0].execute).toBe('function');
  });

  it('getToolDefinition returns specific tool', () => {
    const def = discoverer.getToolDefinition('listUsers');
    expect(def).toBeDefined();
    expect(def!.name).toBe('listUsers');
  });

  it('removeDiscoveredTool removes the tool', () => {
    expect(discoverer.removeDiscoveredTool('listUsers')).toBe(true);
    expect(discoverer.getDiscoveredTool('listUsers')).toBeUndefined();
    expect(discoverer.getDiscoveredTools().length).toBe(4);
  });

  it('removeDiscoveredTool returns false for unknown', () => {
    expect(discoverer.removeDiscoveredTool('nonexistent')).toBe(false);
  });

  it('clear removes all tools', () => {
    discoverer.clear();
    expect(discoverer.getDiscoveredTools().length).toBe(0);
    expect(discoverer.getDiscoveryRecords().length).toBe(0);
  });

  it('getStats returns correct stats', () => {
    const stats = discoverer.getStats();
    expect(stats.totalTools).toBe(5);
    expect(stats.totalDiscoveries).toBe(1);
    expect(stats.sources).toEqual(['test-source']);
  });
});

describe('AutomaticToolDiscoverer — error handling', () => {
  let discoverer: AutomaticToolDiscoverer;

  beforeEach(() => {
    discoverer = new AutomaticToolDiscoverer();
  });

  it('handles parseOpenApiSpec with non-object paths', () => {
    const endpoints = discoverer.parseOpenApiSpec({ paths: null });
    expect(endpoints.length).toBe(0);
  });

  it('handles parseOpenApiSpec with empty paths object', () => {
    const endpoints = discoverer.parseOpenApiSpec({ paths: {} });
    expect(endpoints.length).toBe(0);
  });

  it('handles malformed path items gracefully', () => {
    const endpoints = discoverer.parseOpenApiSpec({
      paths: { '/test': { get: null, post: 'invalid' } },
    });
    expect(endpoints.length).toBe(0);
  });

  it('discovers tools with generateExecuteFn disabled', () => {
    const noExec = new AutomaticToolDiscoverer();
    const result = noExec.discoverFromSpec(MOCK_SPEC, 'test', { generateExecuteFn: false });
    expect(result.toolsGenerated).toBe(5);
    const tool = noExec.getDiscoveredTool('listUsers')!;
    expect(tool.tool.name).toBe('listUsers');
  });
});

describe('AutomaticToolDiscoverer — operationIdToToolName', () => {
  let discoverer: AutomaticToolDiscoverer;

  beforeEach(() => {
    discoverer = new AutomaticToolDiscoverer();
  });

  it('uses operationId as-is when clean', () => {
    const spec = {
      paths: {
        '/data': { get: { operationId: 'fetchData', responses: { '200': { description: 'OK' } } } },
      },
    };
    discoverer.discoverFromSpec(spec, 'test');
    expect(discoverer.getDiscoveredTool('fetchData')).toBeDefined();
  });

  it('sanitizes operationId with special chars', () => {
    const spec = {
      paths: {
        '/data': { get: { operationId: 'fetch data!@#', responses: { '200': { description: 'OK' } } } },
      },
    };
    discoverer.discoverFromSpec(spec, 'test');
    const tools = discoverer.getDiscoveredTools();
    expect(tools[0].name).not.toContain(' ');
  });
});

describe('AutomaticToolDiscoverer — execute function', () => {
  let discoverer: AutomaticToolDiscoverer;

  beforeEach(() => {
    discoverer = new AutomaticToolDiscoverer();
    discoverer.discoverFromSpec({
      openapi: '3.0.0',
      info: { title: 'Test', version: '1.0.0' },
      paths: {
        '/echo': {
          post: {
            operationId: 'echo',
            summary: 'Echo test',
            requestBody: {
              required: true,
              content: { 'application/json': { schema: { type: 'object', properties: { message: { type: 'string' } } } } },
            },
            responses: { '200': { description: 'Echo response' } },
          },
        },
      },
    }, 'test');
  });

  it('creates a callable execute function', () => {
    const def = discoverer.getToolDefinition('echo')!;
    expect(typeof def.execute).toBe('function');
  });
});
