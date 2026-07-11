import { Hono } from 'hono';
import { createHandler, safeInt } from '../lib/BaseRouter';
import { ApiError } from '../lib/ApiError';
import {
  getState, getConfig, saveConfig, getLatestScores, getLeaderboard,
  getPrompts, addPrompt, savePrompts, getRecommendations,
  updateRecommendation, approveRecommendation, rejectRecommendation,
  getDriftReports, getRecentDrift, getRunHistory, getScores,
} from '../ai/lab/store';
import { logger } from '../observability/logger';
import { seedPrompts, getFreshPrompts } from '../ai/lab/seeds';
import { runBenchmark, isRunning, getRunStatus } from '../ai/lab/benchmark';
import { generateRecommendations } from '../ai/lab/recommender';
import { getWeights } from '../ai/lab/scorer';
import { DEFAULT_CONFIG } from '../ai/lab/types';
import type { LabConfig } from '../ai/lab/types';

const app = new Hono();

app.get('/health', createHandler((c) => {
  const s = getState();
  const status = getRunStatus();
  return c.json({
    ok: true,
    enabled: s.config.enabled,
    promptsCount: s.prompts.length,
    scoresCount: s.scores.length,
    recommendationsPending: s.recommendations.filter(r => r.status === 'pending').length,
    driftCount: s.driftReports.length,
    lastRun: s.lastRun?.status || null,
    runHistory: s.runHistory.length,
    ...status,
  });
}));

app.get('/config', createHandler((c) => {
  return c.json(getConfig());
}));

app.put('/config', createHandler(async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body) throw ApiError.badRequest('Invalid JSON body');
  const current = getConfig();
  const updated: LabConfig = {
    ...current,
    ...body,
    updatedAt: new Date().toISOString(),
  };
  saveConfig(updated);
  return c.json(updated);
}));

app.get('/scores', createHandler((c) => {
  const model = c.req.query('model') || undefined;
  const taskType = c.req.query('taskType') || undefined;
  const limit = safeInt(c.req.query('limit'), 100, 1);
  const scores = getScores({ model, taskType, limit });
  return c.json({ scores, total: scores.length });
}));

app.get('/scores/latest', createHandler((c) => {
  const scores = getLatestScores();
  return c.json({ scores, total: scores.length });
}));

app.get('/leaderboard', createHandler((c) => {
  const taskType = c.req.query('taskType') || undefined;
  const limit = safeInt(c.req.query('limit'), 50, 1);
  const leaderboard = getLeaderboard(taskType, limit);
  return c.json({ leaderboard, total: leaderboard.length });
}));

app.get('/recommendations', createHandler((c) => {
  const status = c.req.query('status') || undefined;
  const recs = getRecommendations(status);
  return c.json({ recommendations: recs, total: recs.length });
}));

app.get('/recommendations/pending', createHandler((c) => {
  const recs = getRecommendations('pending');
  return c.json({ recommendations: recs, total: recs.length });
}));

app.post('/recommendations/:id/approve', createHandler((c) => {
  const updated = approveRecommendation(c.req.param('id')!);
  if (!updated) throw ApiError.notFound('Recommendation');
  return c.json(updated);
}));

app.post('/recommendations/:id/reject', createHandler((c) => {
  const updated = rejectRecommendation(c.req.param('id')!);
  if (!updated) throw ApiError.notFound('Recommendation');
  return c.json(updated);
}));

app.post('/recommendations/generate', createHandler((c) => {
  const recs = generateRecommendations();
  return c.json({ generated: recs.length, recommendations: recs });
}));

app.get('/drift', createHandler((c) => {
  const limit = safeInt(c.req.query('limit'), 50, 1);
  const reports = getDriftReports(limit);
  return c.json({ reports, total: reports.length });
}));

app.get('/drift/recent', createHandler((c) => {
  const hours = safeInt(c.req.query('hours'), 24, 1, 168);
  const reports = getRecentDrift(hours);
  return c.json({ reports, total: reports.length });
}));

app.get('/prompts', createHandler((c) => {
  const taskType = c.req.query('taskType') || undefined;
  const prompts = getPrompts(taskType);
  return c.json({ prompts, total: prompts.length });
}));

app.post('/prompts/seed', createHandler((c) => {
  const count = seedPrompts();
  return c.json({ seeded: count, message: count > 0 ? `Seeded ${count} prompts` : 'Prompts already seeded' });
}));

app.get('/prompts/fresh', createHandler((c) => {
  const prompts = getFreshPrompts();
  return c.json({ prompts, total: prompts.length });
}));

app.get('/runs', createHandler((c) => {
  const limit = safeInt(c.req.query('limit'), 50, 1);
  const runs = getRunHistory(limit);
  return c.json({ runs, total: runs.length });
}));

app.post('/run', createHandler(async (c) => {
  const result = await runBenchmark();
  return c.json(result);
}));

app.post('/run/async', createHandler((c) => {
  if (isRunning()) {
    throw ApiError.conflict('Benchmark already running');
  }
  runBenchmark().catch((err) => {
    logger.error('[LAB] Async benchmark failed:', err?.message || err);
  });
  return c.json({ message: 'Benchmark started', running: true });
}));

app.get('/status', createHandler((c) => {
  const status = getRunStatus();
  return c.json(status);
}));

app.get('/weights', createHandler((c) => {
  return c.json(getWeights());
}));

app.get('/summary', createHandler((c) => {
  const s = getState();
  const latest = getLatestScores();
  const pending = getRecommendations('pending');
  const drift24h = getRecentDrift(24);
  const status = getRunStatus();

  const byTaskType: Record<string, { total: number; avgScore: number; topModel: string; topScore: number }> = {};
  const taskTypes = ['micro', 'tiny', 'brief', 'normal', 'long', 'complex'];
  for (const tt of taskTypes) {
    const ttScores = latest.filter(s => s.taskType === tt);
    if (ttScores.length > 0) {
      ttScores.sort((a, b) => b.totalScore - a.totalScore);
      byTaskType[tt] = {
        total: ttScores.length,
        avgScore: Math.round(ttScores.reduce((sum, s) => sum + s.totalScore, 0) / ttScores.length * 10) / 10,
        topModel: ttScores[0].model,
        topScore: ttScores[0].totalScore,
      };
    }
  }

  return c.json({
    promptsCount: s.prompts.length,
    scoresCount: latest.length,
    modelsTracked: [...new Set(latest.map(s => s.model))].length,
    recommendationsPending: pending.length,
    drift24hCount: drift24h.length,
    driftCritical24h: drift24h.filter(d => d.severity === 'critical').length,
    byTaskType,
    lastRun: s.lastRun,
    running: status.running,
    enabled: s.config.enabled,
  });
}));

export default app;
