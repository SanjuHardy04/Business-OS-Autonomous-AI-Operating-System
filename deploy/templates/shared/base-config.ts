import type { AgentConfig } from '@/server/agents/agent-config-types';
import type { AgentArchetype, ArchetypeDefaults, DeploymentTemplate, GuardrailsConfig, ObservabilityConfig } from './types';

export const ARCHETYPE_DEFAULTS: Record<AgentArchetype, ArchetypeDefaults> = {
  analyst: {
    department: 'sec-risk',
    budget: 15,
    personalityId: 'the-analyst',
    model: 'claude-sonnet-4-20250514',
    rateLimit: 30,
    tools: ['search', 'web-search', 'read-file', 'data-analysis', 'report-generation'],
    autonomyLevel: 2,
  },
  writer: {
    department: 'marketing',
    budget: 20,
    personalityId: 'the-creator',
    model: 'claude-sonnet-4-20250514',
    rateLimit: 20,
    tools: ['content-creation', 'web-search', 'image-search', 'file-edit', 'social-media'],
    autonomyLevel: 2,
  },
  coder: {
    department: 'engineering',
    budget: 30,
    personalityId: 'the-analyst',
    model: 'claude-sonnet-4-20250514',
    rateLimit: 40,
    tools: ['code-generation', 'code-review', 'file-read', 'file-edit', 'debugging', 'testing', 'git-operations'],
    autonomyLevel: 2,
  },
  support: {
    department: 'sales',
    budget: 10,
    personalityId: 'the-helper',
    model: 'claude-haiku-3-5-sonnet-20241022',
    rateLimit: 60,
    tools: ['faq-lookup', 'ticketing', 'customer-lookup', 'knowledge-base', 'web-search'],
    autonomyLevel: 2,
  },
};

const ARCHETYPE_LABELS: Record<AgentArchetype, { name: string; role: string; icon: string; accent: string }> = {
  analyst: {
    name: 'Analyst Agent',
    role: 'Precise, thorough, and conservative. Every claim backed by data. Cautious about risks and meticulous in explanations.',
    icon: '🔍',
    accent: 'violet',
  },
  writer: {
    name: 'Writer Agent',
    role: 'Imaginative, enthusiastic, and bold. Creates compelling content and communicates with energy.',
    icon: '✍️',
    accent: 'amber',
  },
  coder: {
    name: 'Coder Agent',
    role: 'Precise and methodical software engineer. Generates, reviews, and debugs production-quality code.',
    icon: '💻',
    accent: 'emerald',
  },
  support: {
    name: 'Support Agent',
    role: 'Warm, empathetic, and patient. Explains things clearly and kindly. Prioritizes user experience.',
    icon: '🎧',
    accent: 'sky',
  },
};

function generateId(prefix: string): string {
  const suffix = Math.random().toString(36).substring(2, 10);
  return `${prefix}-${suffix}`;
}

export function createAgentConfig(
  archetype: AgentArchetype,
  overrides?: Partial<AgentConfig>,
): AgentConfig {
  const def = ARCHETYPE_DEFAULTS[archetype];
  if (!def) throw new Error(`Unknown archetype: ${archetype}`);

  const label = ARCHETYPE_LABELS[archetype];
  const id = generateId(archetype);

  return {
    id,
    name: label.name,
    role: label.role,
    model: def.model,
    autonomyLevel: def.autonomyLevel,
    tier: 'worker',
    departmentId: def.department,
    dailyBudget: def.budget,
    icon: label.icon,
    accentColor: label.accent,
    personalityProfileId: def.personalityId,
    toolNames: [...def.tools],
    useSystemKey: true,
    ...overrides,
  };
}

function buildGuardrails(archetype: AgentArchetype): GuardrailsConfig {
  const def = ARCHETYPE_DEFAULTS[archetype];
  return {
    rateLimit: def.rateLimit,
    maxTokensPerRequest: 4096,
    maxConcurrentRequests: 5,
    allowedDomains: ['*'],
    blockedPatterns: [],
    requireApproval: def.rateLimit > 40,
  };
}

function buildObservability(archetype: AgentArchetype): ObservabilityConfig {
  return {
    tracing: true,
    otlpEndpoint: 'http://localhost:4318/v1/traces',
    serviceName: `aethos-${archetype}-agent`,
    sampleRate: 0.5,
    langSmithProject: `aethos-${archetype}`,
    metrics: true,
    logging: 'info',
  };
}

function buildComposeProfile(archetype: AgentArchetype): string {
  const def = ARCHETYPE_DEFAULTS[archetype];
  const upper = archetype.toUpperCase();

  return [
    `${archetype}-agent:`,
    '  build:',
    '    context: ../..',
    '    dockerfile: deploy/docker/agent.Dockerfile',
    `  image: aethos/${archetype}-agent:latest`,
    `  container_name: aethos-${archetype}-agent`,
    '  ports:',
    '    - "3001"',
    '  environment:',
    `    - AGENT_ID=\${${upper}_AGENT_ID}`,
    `    - AGENT_ROLE=${ARCHETYPE_LABELS[archetype].role.substring(0, 80)}`,
    `    - AGENT_MODEL=${def.model}`,
    `    - AGENT_DEPARTMENT=${def.department}`,
    `    - AGENT_BUDGET=${def.budget}`,
    `    - AGENT_RATE_LIMIT=${def.rateLimit}`,
    `    - OTEL_SERVICE_NAME=aethos-${archetype}-agent`,
    `    - OTEL_EXPORTER_OTLP_ENDPOINT=\${OTEL_EXPORTER_OTLP_ENDPOINT:-http://jaeger:4318}`,
    '  env_file:',
    '    - ../../.env',
    '  volumes:',
    '    - ~/.business-os:/root/.business-os',
    '  restart: unless-stopped',
    '  labels:',
    `    - "aethos.archetype=${archetype}"`,
    `    - "aethos.department=${def.department}"`,
    '    - "aethos.tier=worker"',
    '  depends_on:',
    '    - jaeger',
    '  networks:',
    '    - aethos',
    '',
  ].join('\n');
}

function buildEndpoints(archetype: AgentArchetype): string {
  const def = ARCHETYPE_DEFAULTS[archetype];
  const tools = def.tools.map(t => `    // useTool('${t}', { ... })`).join('\n');

  return [
    `// ${archetype}-agent endpoints`,
    'import { Hono } from \'hono\';',
    `import { createAgentConfig } from '../../deploy/templates/shared/base-config';`,
    '',
    `const app = new Hono();`,
    `const config = createAgentConfig('${archetype}');`,
    '',
    '// Health check',
    'app.get(\'/health\', (c) => c.json({ status: \'ok\', agent: config.id }));',
    '',
    `// ${ARCHETYPE_LABELS[archetype].name} execute`,
    'app.post(\'/execute\', async (c) => {',
    '  const body = await c.req.json();',
    '  return c.json({',
    '    agentId: config.id,',
    '    archetype: config.personalityProfileId,',
    '    department: config.departmentId,',
    '    result: \'pending\',',
    '    input: body,',
    '  });',
    '});',
    '',
    '// Available tools',
    'app.get(\'/tools\', (c) => c.json({',
    `  tools: ${JSON.stringify(def.tools)},`,
    '}));',
    '',
    '// Rate limit status',
    'app.get(\'/limits\', (c) => c.json({',
    `  rateLimit: ${def.rateLimit},`,
    '  concurrency: 5,',
    '}));',
    '',
    `export default app;`,
  ].join('\n');
}

export function createDeploymentTemplate(archetype: AgentArchetype): DeploymentTemplate {
  return {
    archetype,
    manifest: createAgentConfig(archetype),
    compose: buildComposeProfile(archetype),
    endpoints: buildEndpoints(archetype),
    guardrails: buildGuardrails(archetype),
    observability: buildObservability(archetype),
  };
}
