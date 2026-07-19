import type { AgentArchetype } from './types';
import { loadManifest } from './manifest-loader';
import { loadGuardrails } from './guardrails';
import type { GuardrailsConfig } from './types';

export interface AgentEndpointConfig {
  archetype: AgentArchetype;
  healthPath: string;
  executePath: string;
  toolsPath: string;
  limitsPath: string;
  guardrails: GuardrailsConfig;
  allowedMethods: string[];
  authRequired: boolean;
}

export function getEndpointConfig(archetype: AgentArchetype): AgentEndpointConfig {
  const guardrails = loadGuardrails(archetype);
  return {
    archetype,
    healthPath: '/health',
    executePath: '/execute',
    toolsPath: '/tools',
    limitsPath: '/limits',
    guardrails,
    allowedMethods: ['GET', 'POST'],
    authRequired: archetype === 'coder',
  };
}

export function buildHonoRoutes(archetype: AgentArchetype): string {
  const config = getEndpointConfig(archetype);
  const manifest = loadManifest(archetype);

  return [
    `import { Hono } from 'hono'`,
    '',
    `const app = new Hono()`,
    '',
    `// ${archetype} agent — ${manifest.name}`,
    `app.get('${config.healthPath}', (c) => c.json({ status: 'ok', agent: '${manifest.id}' }))`,
    '',
    `app.post('${config.executePath}', async (c) => {`,
    `  const body = await c.req.json()`,
    `  return c.json({ agentId: '${manifest.id}', archetype: '${archetype}', result: 'pending' })`,
    `})`,
    '',
    `app.get('${config.toolsPath}', (c) => c.json({ tools: ${JSON.stringify(manifest.toolNames)} }))`,
    '',
    `app.get('${config.limitsPath}', (c) => c.json({`,
    `  rateLimit: ${config.guardrails.rateLimit},`,
    `  maxTokens: ${config.guardrails.maxTokensPerRequest},`,
    `  concurrency: ${config.guardrails.maxConcurrentRequests},`,
    `}))`,
    '',
    `export default app`,
  ].join('\n');
}
