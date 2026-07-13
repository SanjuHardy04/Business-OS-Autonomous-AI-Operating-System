import { Hono } from 'hono';
import {
  getAllAgentProfiles, getAgentProfile,
  getHealth, seedAgentProfiles, resetTrustCustomerData,
} from '../trust-customer/store';
import { runTrustPipeline, trustPipelineBatch } from '../trust-customer/engine';
import { getConfig, updateConfig, resetConfig, TrustCustomerConfigSchema } from '../trust-customer/config';
import { seedAgentTrustProfiles as seedData } from '../trust-customer/seeds';
import { createHandler, validateBody } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';
import { z } from 'zod';

const app = new Hono();

const TrustPipelineInputSchema = z.object({
  agentId: z.string().min(1),
  agentName: z.string().optional(),
  sessionId: z.string().optional(),
  customerId: z.string().optional(),
  claim: z.string().min(1),
  sourceType: z.enum(['sop', 'analytics', 'agent_observation', 'inference']),
  sourceLabel: z.string().min(1),
  sourceId: z.string().optional(),
  sourceTitle: z.string().optional(),
  sourceUrl: z.string().optional(),
  dataAgeHours: z.number().min(0).default(0),
  dataValue: z.number().nullable().default(null),
  claimedValue: z.number().nullable().default(null),
  isPrediction: z.boolean().default(false),
  crossReferenceValue: z.number().nullable().default(null),
  isEnterprise: z.boolean().default(false),
  isSocialMedia: z.boolean().default(false),
  sessionCurrentMode: z.enum(['full', 'natural', 'minimal', 'internal']).nullable().default(null),
});

const BatchPipelineSchema = z.object({
  inputs: z.array(TrustPipelineInputSchema).min(1).max(100),
});

app.get('/health', createHandler((c) => {
  const h = getHealth();
  return c.json({ ...h, status: 'healthy' });
}));

app.get('/', createHandler((c) => {
  const profiles = getAllAgentProfiles();
  return c.json({ profiles, total: profiles.length });
}));

app.get('/config', createHandler((c) => {
  return c.json(getConfig());
}));

app.put('/config', createHandler(async (c) => {
  const body = await validateBody(c, TrustCustomerConfigSchema.partial());
  const updated = updateConfig(body);
  return c.json(updated);
}));

app.post('/config/reset', createHandler(async (c) => {
  resetConfig();
  return c.json({ success: true });
}));

app.get('/profiles', createHandler((c) => {
  const agentId = c.req.query('agentId');
  if (agentId) {
    const profile = getAgentProfile(agentId);
    if (!profile) throw ApiError.notFound('Trust Customer profile', agentId);
    return c.json(profile);
  }
  const profiles = getAllAgentProfiles();
  return c.json({ profiles, total: profiles.length });
}));

app.post('/pipeline', createHandler(async (c) => {
  const data = await validateBody(c, TrustPipelineInputSchema);
  const result = await runTrustPipeline(data);
  return c.json(result, 201);
}));

app.post('/pipeline/batch', createHandler(async (c) => {
  const data = await validateBody(c, BatchPipelineSchema);
  const results = await trustPipelineBatch(data.inputs);
  return c.json({ results, total: results.length });
}));

app.post('/seed', createHandler(async (c) => {
  const count = await seedAgentProfiles(seedData);
  return c.json({ seeded: count, message: count > 0 ? `Seeded ${count} trust customer profiles` : 'Profiles already seeded' });
}));

app.post('/reset', createHandler(async (c) => {
  await resetTrustCustomerData();
  return c.json({ success: true, message: 'Trust Customer system reset. Run /seed to reinitialize.' });
}));

export default app;
