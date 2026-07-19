import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { existsSync, readFileSync, rmSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { parse } from 'yaml';
import { AgentConfigSchema } from '@/server/agents/agent-config-types';
import { ARCHETYPE_DEFAULTS, createDeploymentTemplate } from '../shared/base-config';
import { loadAllManifests, validateManifest } from '../shared/manifest-loader';
import { loadAllGuardrails, validateGuardrails } from '../shared/guardrails';
import { getObservabilityConfig, generateOtelEnvVars, buildOtelInitSnippet } from '../shared/observability';
import { getEndpointConfig, buildHonoRoutes } from '../shared/agent-endpoints';
import { generateDeployments } from '../generate';
import type { AgentArchetype, GuardrailsConfig, ObservabilityConfig } from '../shared/types';

const ARCHETYPES: AgentArchetype[] = ['analyst', 'writer', 'coder', 'support'];
const OUTPUT_DIR = resolve('deploy/templates/__tests__/out');

describe('Guardrails (Task 8)', () => {
  test('all 4 guardrails load', () => {
    const map = loadAllGuardrails();
    expect(map.size).toBe(4);
  });

  test('each guardrails config is valid', () => {
    const map = loadAllGuardrails();
    for (const [, config] of map) {
      const errors = validateGuardrails(config);
      expect(errors).toEqual([]);
    }
  });

  test('coder has highest max tokens', () => {
    const coder = loadAllGuardrails().get('coder')!;
    const support = loadAllGuardrails().get('support')!;
    expect(coder.maxTokensPerRequest).toBeGreaterThan(support.maxTokensPerRequest);
  });

  test('support has highest rate limit', () => {
    const support = loadAllGuardrails().get('support')!;
    const analyst = loadAllGuardrails().get('analyst')!;
    expect(support.rateLimit).toBeGreaterThan(analyst.rateLimit);
  });

  test('all guardrails have positive values', () => {
    const map = loadAllGuardrails();
    for (const [, config] of map) {
      expect(config.rateLimit).toBeGreaterThan(0);
      expect(config.maxTokensPerRequest).toBeGreaterThan(0);
      expect(config.maxConcurrentRequests).toBeGreaterThan(0);
    }
  });

  test('all guardrails have required sections', () => {
    const map = loadAllGuardrails();
    for (const [, config] of map) {
      expect(config.allowedDomains).toBeDefined();
      expect(config.blockedPatterns).toBeDefined();
      expect(config.requireHumanReviewForActions).toBeDefined();
    }
  });
});

describe('Observability (Task 7)', () => {
  test('all 4 archetypes have observability configs', () => {
    for (const a of ARCHETYPES) {
      const config = getObservabilityConfig(a);
      expect(config.serviceName).toBe(`aethos-${a}-agent`);
      expect(config.tracing).toBe(true);
      expect(config.otlpEndpoint).toBeTruthy();
    }
  });

  test('support has lowest sample rate', () => {
    const support = getObservabilityConfig('support');
    const coder = getObservabilityConfig('coder');
    expect(support.sampleRate).toBeLessThan(coder.sampleRate);
  });

  test('generateOtelEnvVars returns complete env map', () => {
    for (const a of ARCHETYPES) {
      const env = generateOtelEnvVars(a);
      expect(env.OTEL_SERVICE_NAME).toBe(`aethos-${a}-agent`);
      expect(env.OTEL_EXPORTER_OTLP_ENDPOINT).toBeTruthy();
      expect(env.OTEL_TRACES_SAMPLER).toBeTruthy();
      expect(env.OTEL_LOG_LEVEL).toBeTruthy();
    }
  });

  test('buildOtelInitSnippet produces valid code', () => {
    const snippet = buildOtelInitSnippet('analyst');
    expect(snippet).toContain('initOtel');
    expect(snippet).toContain('aethos-analyst-agent');
    expect(snippet).toContain('sampleRate: 0.5');
  });

  test('getLowestBudgetArchetype returns support', () => {
    const { getLowestBudgetArchetype } = require('../shared/observability');
    expect(getLowestBudgetArchetype()).toBe('support');
  });
});

describe('Agent Endpoints (Task 6)', () => {
  test('all 4 archetypes have endpoint configs', () => {
    for (const a of ARCHETYPES) {
      const config = getEndpointConfig(a);
      expect(config.archetype).toBe(a);
      expect(config.healthPath).toBe('/health');
      expect(config.executePath).toBe('/execute');
    }
  });

  test('coder requires auth', () => {
    const config = getEndpointConfig('coder');
    expect(config.authRequired).toBe(true);
  });

  test('support does not require auth', () => {
    const config = getEndpointConfig('support');
    expect(config.authRequired).toBe(false);
  });

  test('buildHonoRoutes returns executable code', () => {
    for (const a of ARCHETYPES) {
      const code = buildHonoRoutes(a);
      expect(code).toContain("import { Hono } from 'hono'");
      expect(code).toContain(`app.get('/health',`);
      expect(code).toContain(`'${a}-agent'`);
    }
  });

  test('endpoint routes include rate limits from guardrails', () => {
    const code = buildHonoRoutes('analyst');
    expect(code).toContain('30');
    const supportCode = buildHonoRoutes('support');
    expect(supportCode).toContain('60');
  });
});

describe('Generate Script (Task 9)', () => {
  const testDir = OUTPUT_DIR;

  beforeAll(() => {
    if (existsSync(testDir)) rmSync(testDir, { recursive: true });
    mkdirSync(testDir, { recursive: true });
  });

  afterAll(() => {
    if (existsSync(testDir)) rmSync(testDir, { recursive: true });
  });

  test('generates all 4 archetype directories', () => {
    const files = generateDeployments({ outputDir: testDir });
    expect(files.length).toBeGreaterThanOrEqual(16);
    for (const a of ARCHETYPES) {
      expect(existsSync(join(testDir, a))).toBe(true);
    }
  });

  test('generated manifests pass Zod validation', () => {
    generateDeployments({ outputDir: testDir });
    for (const a of ARCHETYPES) {
      const yaml = readFileSync(join(testDir, a, 'agent-manifest.yaml'), 'utf-8');
      const parsed = parse(yaml);
      const result = AgentConfigSchema.safeParse(parsed);
      expect(result.success).toBe(true);
    }
  });

  test('generated guardrails are valid JSON', () => {
    generateDeployments({ outputDir: testDir });
    for (const a of ARCHETYPES) {
      const raw = readFileSync(join(testDir, a, 'guardrails.json'), 'utf-8');
      const parsed = JSON.parse(raw) as GuardrailsConfig;
      expect(parsed.rateLimit).toBeGreaterThan(0);
    }
  });

  test('generated with compose produces extra file', () => {
    const files = generateDeployments({ outputDir: testDir, includeCompose: true });
    const hasCompose = files.some(f => f.endsWith('docker-compose.generated.yml'));
    expect(hasCompose).toBe(true);
  });

  test('generated with env template produces .env.template', () => {
    const files = generateDeployments({ outputDir: testDir, includeEnv: true });
    const hasEnv = files.some(f => f.endsWith('.env.template'));
    expect(hasEnv).toBe(true);
  });
});

describe('Cross-archetype consistency', () => {
  test('budget sum matches expected', () => {
    const total = ARCHETYPES.reduce((sum, a) => sum + ARCHETYPE_DEFAULTS[a].budget, 0);
    expect(total).toBe(75);
  });

  test('all manifests load and are Zod-valid', () => {
    const map = loadAllManifests();
    for (const [, config] of map) {
      const result = validateManifest(config as unknown as Record<string, unknown>);
      expect(result.success).toBe(true);
    }
  });

  test('each archetype has unique service name', () => {
    const names = ARCHETYPES.map(a => getObservabilityConfig(a).serviceName);
    expect(new Set(names).size).toBe(names.length);
  });

  test('deployment template is complete for each archetype', () => {
    for (const a of ARCHETYPES) {
      const t = createDeploymentTemplate(a);
      expect(t.archetype).toBe(a);
      expect(t.manifest.id).toBeTruthy();
      expect(t.compose).toBeTruthy();
      expect(t.endpoints).toBeTruthy();
      expect(t.guardrails.rateLimit).toBeGreaterThan(0);
      expect(t.observability.tracing).toBe(true);
    }
  });
});
