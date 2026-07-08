import { Hono } from 'hono';
import {
  getState, getConfig, saveConfig, getLatestScores, getLeaderboard,
  getPrompts, addPrompt, savePrompts, getRecommendations,
  updateRecommendation, approveRecommendation, rejectRecommendation,
  getDriftReports, getRecentDrift, getRunHistory, getScores,
} from '../ai/lab/store';
import { seedPrompts, getFreshPrompts } from '../ai/lab/seeds';
import { runBenchmark, isRunning, getRunStatus } from '../ai/lab/benchmark';
import { generateRecommendations } from '../ai/lab/recommender';
import { getWeights } from '../ai/lab/scorer';
import { DEFAULT_CONFIG } from '../ai/lab/types';
import type { LabConfig } from '../ai/lab/types';

const app = new Hono();

app.get('/health', (c) => {
  try {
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
  } catch (err: any) {
    return c.json({ ok: false, error: err?.message || 'Health check failed' }, 500);
  }
});

app.get('/config', (c) => {
  try {
    return c.json(getConfig());
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get config' }, 500);
  }
});

app.put('/config', async (c) => {
  try {
    const body = await c.req.json().catch(() => null);
    if (!body) return c.json({ error: 'Invalid JSON body' }, 400);
    const current = getConfig();
    const updated: LabConfig = {
      ...current,
      ...body,
      updatedAt: new Date().toISOString(),
    };
    saveConfig(updated);
    return c.json(updated);
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to update config' }, 500);
  }
});

app.get('/scores', (c) => {
  try {
    const model = c.req.query('model') || undefined;
    const taskType = c.req.query('taskType') || undefined;
    const limit = c.req.query('limit') ? parseInt(c.req.query('limit')!) : undefined;
    const scores = getScores({ model, taskType, limit });
    return c.json({ scores, total: scores.length });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get scores' }, 500);
  }
});

app.get('/scores/latest', (c) => {
  try {
    const scores = getLatestScores();
    return c.json({ scores, total: scores.length });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get latest scores' }, 500);
  }
});

app.get('/leaderboard', (c) => {
  try {
    const taskType = c.req.query('taskType') || undefined;
    const limit = c.req.query('limit') ? parseInt(c.req.query('limit')!) : undefined;
    const leaderboard = getLeaderboard(taskType, limit);
    return c.json({ leaderboard, total: leaderboard.length });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get leaderboard' }, 500);
  }
});

app.get('/recommendations', (c) => {
  try {
    const status = c.req.query('status') || undefined;
    const recs = getRecommendations(status);
    return c.json({ recommendations: recs, total: recs.length });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get recommendations' }, 500);
  }
});

app.get('/recommendations/pending', (c) => {
  try {
    const recs = getRecommendations('pending');
    return c.json({ recommendations: recs, total: recs.length });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get pending recommendations' }, 500);
  }
});

app.post('/recommendations/:id/approve', (c) => {
  try {
    const updated = approveRecommendation(c.req.param('id'));
    if (!updated) return c.json({ error: 'Recommendation not found' }, 404);
    return c.json(updated);
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to approve' }, 500);
  }
});

app.post('/recommendations/:id/reject', (c) => {
  try {
    const updated = rejectRecommendation(c.req.param('id'));
    if (!updated) return c.json({ error: 'Recommendation not found' }, 404);
    return c.json(updated);
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to reject' }, 500);
  }
});

app.post('/recommendations/generate', (c) => {
  try {
    const recs = generateRecommendations();
    return c.json({ generated: recs.length, recommendations: recs });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to generate recommendations' }, 500);
  }
});

app.get('/drift', (c) => {
  try {
    const limit = c.req.query('limit') ? parseInt(c.req.query('limit')!) : undefined;
    const reports = getDriftReports(limit);
    return c.json({ reports, total: reports.length });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get drift reports' }, 500);
  }
});

app.get('/drift/recent', (c) => {
  try {
    const hours = c.req.query('hours') ? parseInt(c.req.query('hours')!) : 24;
    const reports = getRecentDrift(hours);
    return c.json({ reports, total: reports.length });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get recent drift' }, 500);
  }
});

app.get('/prompts', (c) => {
  try {
    const taskType = c.req.query('taskType') || undefined;
    const prompts = getPrompts(taskType);
    return c.json({ prompts, total: prompts.length });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get prompts' }, 500);
  }
});

app.post('/prompts/seed', (c) => {
  try {
    const count = seedPrompts();
    return c.json({ seeded: count, message: count > 0 ? `Seeded ${count} prompts` : 'Prompts already seeded' });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to seed prompts' }, 500);
  }
});

app.get('/prompts/fresh', (c) => {
  try {
    const prompts = getFreshPrompts();
    return c.json({ prompts, total: prompts.length });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get fresh prompt templates' }, 500);
  }
});

app.get('/runs', (c) => {
  try {
    const limit = c.req.query('limit') ? parseInt(c.req.query('limit')!) : undefined;
    const runs = getRunHistory(limit);
    return c.json({ runs, total: runs.length });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get run history' }, 500);
  }
});

app.post('/run', async (c) => {
  try {
    const result = await runBenchmark();
    return c.json(result);
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to run benchmark' }, 500);
  }
});

app.post('/run/async', (c) => {
  try {
    if (isRunning()) {
      return c.json({ error: 'Benchmark already running' }, 409);
    }
    runBenchmark().catch((err) => {
      console.error('[LAB] Async benchmark failed:', err?.message || err);
    });
    return c.json({ message: 'Benchmark started', running: true });
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to start benchmark' }, 500);
  }
});

app.get('/status', (c) => {
  try {
    const status = getRunStatus();
    return c.json(status);
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get status' }, 500);
  }
});

app.get('/weights', (c) => {
  try {
    return c.json(getWeights());
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get weights' }, 500);
  }
});

app.get('/summary', (c) => {
  try {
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
  } catch (err: any) {
    return c.json({ error: err?.message || 'Failed to get summary' }, 500);
  }
});

export default app;
