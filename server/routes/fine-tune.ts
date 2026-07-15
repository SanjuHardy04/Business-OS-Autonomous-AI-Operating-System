import { Hono } from 'hono';
import { ftPipeline, FineTunePipeline } from '../fine-tune/pipeline';
import type { FtJobConfig, FtJob } from '../fine-tune/types';

const app = new Hono();

app.get('/', async (c) => {
  const status = c.req.query('status');
  const agentId = c.req.query('agentId');
  const jobs = await ftPipeline.listJobs({
    ...(status ? { status } : {}),
    ...(agentId ? { agentId } : {}),
  });
  return c.json(jobs);
});

app.get('/:id', async (c) => {
  const job = await ftPipeline.getJob(c.req.param('id'));
  if (!job) return c.json({ error: 'Fine-tune job not found' }, 404);
  return c.json(job);
});

app.post('/', async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || !body.config) {
    return c.json({ error: 'config is required' }, 400);
  }

  const config = body.config as FtJobConfig;
  if (!config.provider || !config.model || !config.trainingData) {
    return c.json({ error: 'config.provider, config.model, and config.trainingData are required' }, 400);
  }
  if (!Array.isArray(config.trainingData) || config.trainingData.length === 0) {
    return c.json({ error: 'config.trainingData must be a non-empty array' }, 400);
  }

  const autoStart = body.autoStart !== false;
  const agentId = body.agentId;

  if (autoStart) {
    const job = await ftPipeline.runFullPipeline(config, agentId);
    return c.json(job, 201);
  }

  const job = await ftPipeline.createJob(config, agentId);
  return c.json(job, 201);
});

app.post('/:id/start', async (c) => {
  const job = await ftPipeline.startJob(c.req.param('id'));
  if (!job) return c.json({ error: 'Fine-tune job not found' }, 404);
  return c.json(job);
});

app.post('/:id/cancel', async (c) => {
  const job = await ftPipeline.cancelJob(c.req.param('id'));
  if (!job) return c.json({ error: 'Fine-tune job not found' }, 404);
  return c.json(job);
});

app.delete('/:id', async (c) => {
  const deleted = await ftPipeline.deleteJob(c.req.param('id'));
  if (!deleted) return c.json({ error: 'Fine-tune job not found' }, 404);
  return c.json({ success: true });
});

export default app;
