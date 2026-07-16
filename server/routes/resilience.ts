import { Hono } from 'hono';
import { z } from 'zod';
import {
  runDoctor, runFullDiagnosis, runHealer,
  runPredictor, runFullPrediction,
  runCommander, runAutopsy, runChaosExperiment,
  resilienceManifests,
} from '../resilience';
import { createHandler, parseBody, validateBody } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';

const app = new Hono();

app.get('/health', createHandler((c) => {
  return c.json({
    status: 'healthy',
    agents: resilienceManifests.map(m => ({ id: m.id, name: m.name, tier: m.tier })),
    agentCount: resilienceManifests.length,
  });
}));

app.post('/doctor/diagnose', createHandler(async (c) => {
  const result = await runFullDiagnosis();
  return c.json(result);
}));

app.post('/doctor/analyze', createHandler(async (c) => {
  const data = await parseBody(c);
  const healthData = data?.healthData;
  if (!healthData) throw ApiError.badRequest('healthData is required');
  const task = typeof healthData === 'string' ? healthData : JSON.stringify(healthData);
  const result = await runDoctor(task);
  return c.json(result);
}));

app.post('/healer/fix', createHandler(async (c) => {
  const data = await validateBody(c, z.object({
    problem: z.string().min(1),
    rootCause: z.string().min(1),
    subsystem: z.string().min(1),
    severity: z.string().optional(),
  }));
  const task = [
    `## Fix Prescription from System Doctor`,
    `**Problem:** ${data.problem}`,
    `**Root Cause:** ${data.rootCause}`,
    `**Subsystem:** ${data.subsystem}`,
    `**Severity:** ${data.severity || 'sev-4-low'}`,
    ``,
    `Please execute the appropriate remediation for this issue. Validate the fix, execute it, verify it worked, and report the result.`,
  ].join('\n');
  const result = await runHealer(task);
  return c.json(result);
}));

app.post('/predictor/predict', createHandler(async (c) => {
  const data = await parseBody(c);
  const metricsInfo = data?.metricsData ? JSON.stringify(data.metricsData) : 'current system metrics';
  const task = `Analyze the following system data and predict potential future problems: ${metricsInfo}. Check for memory trends, disk usage trends, response time trends, error rate patterns, and any recurring failure patterns. Report every prediction with confidence score and estimated time to impact.`;
  const result = await runPredictor(task);
  return c.json(result);
}));

app.post('/predictor/full', createHandler(async (c) => {
  const result = await runFullPrediction();
  return c.json(result);
}));

app.post('/commander/incident', createHandler(async (c) => {
  const data = await validateBody(c, z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    affectedAgents: z.array(z.string()).optional(),
    severity: z.enum(['sev-1-critical', 'sev-2-high', 'sev-3-medium', 'sev-4-low']).optional(),
  }));
  const task = [
    `## Incident Report`,
    `**Title:** ${data.title}`,
    `**Description:** ${data.description}`,
    `**Affected Agents:** ${(data.affectedAgents || []).join(', ') || 'unknown'}`,
    `**Severity:** ${data.severity || 'sev-4-low'}`,
    ``,
    `Take command of this incident. Declare the severity, coordinate response, track the timeline, communicate status, and write a post-mortem when resolved.`,
  ].join('\n');
  const result = await runCommander(task);
  return c.json(result);
}));

app.post('/autopsy/analyze', createHandler(async (c) => {
  const data = await validateBody(c, z.object({
    errorMessage: z.string().min(1),
    stackTrace: z.string().optional(),
    file: z.string().optional(),
    line: z.number().optional(),
  }));
  const result = await runAutopsy(
    data.stackTrace || '(no stack trace provided)',
    data.errorMessage,
    data.file,
    data.line,
  );
  return c.json(result);
}));

app.post('/chaos/experiment', createHandler(async (c) => {
  const data = await validateBody(c, z.object({
    type: z.string().optional(),
    description: z.string().optional(),
  }));
  const result = await runChaosExperiment(
    data.type || 'agent_kill',
    data.description || 'Run a chaos experiment to test system resilience.',
  );
  return c.json(result);
}));

export default app;
