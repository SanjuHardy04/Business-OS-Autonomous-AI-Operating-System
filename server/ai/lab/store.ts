import { logger } from '../../observability/logger';
import * as fs from 'fs';
import * as path from 'path';
import { getSubDir } from '../../config';
import { withFileLock } from '../../lib/FileLock';
import {
  CONFIG_FILE, PROMPT_STORE_FILE, SCORE_STORE_FILE, DRIFT_STORE_FILE,
  RECOMMENDATION_STORE_FILE, RUN_HISTORY_FILE,
  DEFAULT_CONFIG, MAX_RESULTS, MAX_DRIFT_EVENTS, MAX_RECOMMENDATIONS, MAX_RUN_HISTORY,
} from './types';
import type { LabConfig, LabState, BenchmarkPrompt, ModelScore, DriftReport, Recommendation, BenchmarkRun } from './types';

let state: LabState = {
  config: { ...DEFAULT_CONFIG },
  prompts: [],
  scores: [],
  driftReports: [],
  recommendations: [],
  lastRun: null,
  runHistory: [],
};

function labDir(): string {
  return getSubDir('data');
}

function filePath(name: string): string {
  return path.join(labDir(), name);
}

function atomicWrite(file: string, data: string): void {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, data, 'utf-8');
  if (fs.existsSync(file)) fs.unlinkSync(file);
  fs.renameSync(tmp, file);
}

function readJson<T>(file: string, fallback: T): T {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, 'utf-8')) as T;
  } catch {
    return fallback;
  }
}

function appendJsonl(file: string, record: unknown): void {
  try {
    withFileLock(file, () => {
      fs.appendFileSync(file, JSON.stringify(record) + '\n', 'utf-8');
    }).catch(e => logger.warn('ai-lab-store', 'Lock-based JSONL append failed', { error: (e as Error)?.message }));
  } catch { logger.warn('ai-lab-store', 'Failed to append to JSONL'); }
}

function readJsonl<T>(file: string, max: number): T[] {
  try {
    if (!fs.existsSync(file)) return [];
    const raw = fs.readFileSync(file, 'utf-8').trim();
    if (!raw) return [];
    const lines = raw.split('\n');
    const start = Math.max(0, lines.length - max);
    return lines.slice(start).map(l => {
      try { return JSON.parse(l) as T; } catch { return null; }
    }).filter(Boolean) as T[];
  } catch { return []; }
}

export function loadState(): LabState {
  const config = readJson<LabConfig>(filePath(CONFIG_FILE), { ...DEFAULT_CONFIG });
  const prompts = readJson<BenchmarkPrompt[]>(filePath(PROMPT_STORE_FILE), []);
  const scores = readJson<ModelScore[]>(filePath(SCORE_STORE_FILE), []);
  const driftReports = readJsonl<DriftReport>(filePath(DRIFT_STORE_FILE), MAX_DRIFT_EVENTS);
  const recommendations = readJson<Recommendation[]>(filePath(RECOMMENDATION_STORE_FILE), []);
  const runHistory = readJsonl<BenchmarkRun>(filePath(RUN_HISTORY_FILE), MAX_RUN_HISTORY);
  const runs = runHistory.filter(r => r.id);
  const lastRun = runs.length > 0 ? runs[runs.length - 1] : null;

  state = { config, prompts, scores, driftReports, recommendations: recommendations.slice(0, MAX_RECOMMENDATIONS), lastRun, runHistory: runs.slice(-MAX_RUN_HISTORY) };
  return state;
}

export function getState(): LabState {
  return state;
}

export function saveConfig(config: LabConfig): void {
  state.config = config;
  atomicWrite(filePath(CONFIG_FILE), JSON.stringify(config, null, 2));
}

export function getConfig(): LabConfig {
  return state.config;
}

export function savePrompts(prompts: BenchmarkPrompt[]): void {
  state.prompts = prompts;
  atomicWrite(filePath(PROMPT_STORE_FILE), JSON.stringify(prompts, null, 2));
}

export function getPrompts(taskType?: string): BenchmarkPrompt[] {
  if (taskType) return state.prompts.filter(p => p.taskType === taskType && p.active);
  return state.prompts.filter(p => p.active);
}

export function addPrompt(prompt: BenchmarkPrompt): void {
  state.prompts.push(prompt);
  atomicWrite(filePath(PROMPT_STORE_FILE), JSON.stringify(state.prompts, null, 2));
}

export function saveScores(scores: ModelScore[]): void {
  const lookup = new Map<string, ModelScore>();
  for (const s of scores) {
    lookup.set(`${s.model}|${s.taskType}`, s);
  }
  for (const s of state.scores) {
    const key = `${s.model}|${s.taskType}`;
    if (!lookup.has(key)) lookup.set(key, s);
  }
  state.scores = Array.from(lookup.values()).slice(-MAX_RESULTS);
  atomicWrite(filePath(SCORE_STORE_FILE), JSON.stringify(state.scores, null, 2));
}

export function getScores(options?: { model?: string; taskType?: string; limit?: number }): ModelScore[] {
  let filtered = state.scores;
  if (options?.model) filtered = filtered.filter(s => s.model === options.model);
  if (options?.taskType) filtered = filtered.filter(s => s.taskType === options.taskType);
  filtered.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  return filtered.slice(0, options?.limit || 50);
}

export function getLatestScores(): ModelScore[] {
  const latest = new Map<string, ModelScore>();
  for (const s of state.scores) {
    const key = `${s.model}|${s.taskType}`;
    const existing = latest.get(key);
    if (!existing || new Date(s.timestamp).getTime() > new Date(existing.timestamp).getTime()) {
      latest.set(key, s);
    }
  }
  return Array.from(latest.values());
}

export function appendDrift(report: DriftReport): void {
  state.driftReports.push(report);
  if (state.driftReports.length > MAX_DRIFT_EVENTS) {
    state.driftReports = state.driftReports.slice(-MAX_DRIFT_EVENTS);
  }
  appendJsonl(filePath(DRIFT_STORE_FILE), report);
}

export function getDriftReports(limit?: number): DriftReport[] {
  return state.driftReports.slice(-(limit || 50)).reverse();
}

export function getRecentDrift(hours: number): DriftReport[] {
  const cutoff = Date.now() - hours * 60 * 60 * 1000;
  return state.driftReports.filter(d => new Date(d.timestamp).getTime() >= cutoff).reverse();
}

export function saveRecommendations(recs: Recommendation[]): void {
  state.recommendations = recs.slice(0, MAX_RECOMMENDATIONS);
  atomicWrite(filePath(RECOMMENDATION_STORE_FILE), JSON.stringify(state.recommendations, null, 2));
}

export function getRecommendations(status?: string): Recommendation[] {
  if (status) return state.recommendations.filter(r => r.status === status);
  return state.recommendations;
}

export function addRecommendation(rec: Recommendation): void {
  state.recommendations.unshift(rec);
  if (state.recommendations.length > MAX_RECOMMENDATIONS) {
    state.recommendations = state.recommendations.slice(0, MAX_RECOMMENDATIONS);
  }
  atomicWrite(filePath(RECOMMENDATION_STORE_FILE), JSON.stringify(state.recommendations, null, 2));
}

export function updateRecommendation(id: string, updates: Partial<Recommendation>): Recommendation | null {
  const idx = state.recommendations.findIndex(r => r.id === id);
  if (idx === -1) return null;
  state.recommendations[idx] = { ...state.recommendations[idx], ...updates };
  atomicWrite(filePath(RECOMMENDATION_STORE_FILE), JSON.stringify(state.recommendations, null, 2));
  return state.recommendations[idx];
}

export function appendRun(run: BenchmarkRun): void {
  if (state.runHistory.length >= MAX_RUN_HISTORY) {
    state.runHistory = state.runHistory.slice(-MAX_RUN_HISTORY + 1);
  }
  state.runHistory.push(run);
  state.lastRun = run;
  appendJsonl(filePath(RUN_HISTORY_FILE), run);
}

export function getRunHistory(limit?: number): BenchmarkRun[] {
  return state.runHistory.slice(-(limit || 50)).reverse();
}

export function approveRecommendation(id: string): Recommendation | null {
  return updateRecommendation(id, { status: 'approved', decidedAt: new Date().toISOString() });
}

export function rejectRecommendation(id: string): Recommendation | null {
  return updateRecommendation(id, { status: 'rejected', decidedAt: new Date().toISOString() });
}

export function getLeaderboard(taskType?: string, limit?: number): ModelScore[] {
  const scores = getLatestScores();
  let filtered = scores;
  if (taskType) filtered = filtered.filter(s => s.taskType === taskType);
  filtered.sort((a, b) => b.totalScore - a.totalScore);
  const ranked = filtered.slice(0, limit || 20).map((s, i) => ({ ...s, rank: i + 1 }));
  return ranked;
}
