import { logger } from '../observability/logger';
import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync } from 'fs';
import { join } from 'path';
import type { Sop, SopExecution } from './types';
import { getSubDir } from '../config';
import { SEED_SOPS } from './seeds';

const DATA_DIR = getSubDir('config');
const SOPS_FILE = join(DATA_DIR, 'sops.json');
const SOPS_TMP = join(DATA_DIR, 'sops.json.tmp');
const EXECUTIONS_FILE = join(DATA_DIR, 'sop-executions.json');
const EXECUTIONS_TMP = join(DATA_DIR, 'sop-executions.json.tmp');
const MAX_EXECUTIONS = 500;

let writeQueue: Promise<void> = Promise.resolve();

function ensureDir(): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
}

function loadFromDisk<T>(file: string, fallback: T): T {
  try {
    if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf-8'));
  } catch {
    const tmpFile = file + '.tmp';
    try {
      if (existsSync(tmpFile)) return JSON.parse(readFileSync(tmpFile, 'utf-8'));
    } catch { logger.warn('sop', 'Failed to parse tmp store file'); }
  }
  return fallback;
}

function atomicWrite(file: string, tmpFile: string, data: unknown): void {
  ensureDir();
  const str = JSON.stringify(data, null, 2);
  writeFileSync(tmpFile, str, 'utf-8');
  renameSync(tmpFile, file);
}

function enqueueWrite(file: string, tmpFile: string, data: unknown): void {
  writeQueue = writeQueue.then(() => {
    try {
      atomicWrite(file, tmpFile, data);
    } catch (e) {
      logger.error('sop', `Failed to save ${file}`, { error: e instanceof Error ? e.message : String(e) });
    }
  });
}

let sops: Sop[] = loadFromDisk<Sop[]>(SOPS_FILE, [...SEED_SOPS]);
let executions: SopExecution[] = loadFromDisk<SopExecution[]>(EXECUTIONS_FILE, []);

export function invalidateCache(): void {
  sops = loadFromDisk<Sop[]>(SOPS_FILE, [...SEED_SOPS]);
  executions = loadFromDisk<SopExecution[]>(EXECUTIONS_FILE, []);
}

let runningSops = new Set<string>();

function generateId(): string {
  return `sop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function now(): string {
  return new Date().toISOString();
}

function persistSops(): void {
  enqueueWrite(SOPS_FILE, SOPS_TMP, sops);
}

function persistExecutions(): void {
  if (executions.length > MAX_EXECUTIONS) {
    executions = executions.slice(0, MAX_EXECUTIONS);
  }
  enqueueWrite(EXECUTIONS_FILE, EXECUTIONS_TMP, executions);
}

export function getAllSops(departmentId?: string): Sop[] {
  const list = departmentId ? sops.filter(s => s.departmentId === departmentId) : sops;
  return list.map(s => structuredClone(s));
}

export function getSop(id: string): Sop | undefined {
  const found = sops.find(s => s.id === id);
  return found ? structuredClone(found) : undefined;
}

export function createSop(data: Omit<Sop, 'id' | 'version' | 'createdAt' | 'updatedAt'>): Sop {
  const sop: Sop = {
    ...data,
    id: generateId(),
    version: 1,
    createdAt: now(),
    updatedAt: now(),
  };
  sops.push(sop);
  persistSops();
  return sop;
}

export function updateSop(id: string, data: Partial<Omit<Sop, 'id' | 'version' | 'createdAt' | 'updatedAt'>>): Sop | null {
  const idx = sops.findIndex(s => s.id === id);
  if (idx === -1) return null;
  sops[idx] = { ...sops[idx], ...data, version: sops[idx].version + 1, updatedAt: now() };
  persistSops();
  return sops[idx];
}

export function deleteSop(id: string): boolean {
  const idx = sops.findIndex(s => s.id === id);
  if (idx === -1) return false;
  sops.splice(idx, 1);
  persistSops();
  return true;
}

export function isSopRunning(id: string): boolean {
  return runningSops.has(id);
}

export function setSopRunning(id: string, running: boolean): void {
  if (running) runningSops.add(id);
  else runningSops.delete(id);
}

export function getAllExecutions(sopId?: string): SopExecution[] {
  const list = sopId ? executions.filter(e => e.sopId === sopId) : executions;
  return list.map(e => structuredClone(e)).sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
}

export function getExecution(id: string): SopExecution | undefined {
  const found = executions.find(e => e.id === id);
  return found ? structuredClone(found) : undefined;
}

export function createExecution(sop: Sop): SopExecution {
  const execution: SopExecution = {
    id: `exec-${generateId()}`,
    sopId: sop.id,
    sopName: sop.name,
    status: 'running',
    currentStep: 0,
    totalSteps: sop.steps.length,
    startedAt: now(),
    stepResults: sop.steps.map(s => ({
      order: s.order,
      action: s.action,
      status: 'pending',
      retries: 0,
    })),
  };
  executions.unshift(execution);
  if (executions.length > MAX_EXECUTIONS) {
    executions = executions.slice(0, MAX_EXECUTIONS);
  }
  persistExecutions();
  return execution;
}

export function updateExecution(id: string, data: Partial<SopExecution>): SopExecution | null {
  const idx = executions.findIndex(e => e.id === id);
  if (idx === -1) return null;
  executions[idx] = { ...executions[idx], ...data };
  persistExecutions();
  return executions[idx];
}

export function resetSopsToSeed(): void {
  sops = [...SEED_SOPS];
  executions = [];
  runningSops.clear();
  persistSops();
  persistExecutions();
}
