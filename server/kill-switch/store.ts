import { existsSync, readFileSync, writeFileSync, unlinkSync, renameSync } from 'fs';
import { join } from 'path';
import { BaseFileStore } from '../lib/BaseFileStore';
import {
  AgentKillState,
  AuditEntry,
  CascadeRule,
  KillState,
  AuditEntrySchema,
  CascadeRuleSchema,
  createDefaultKillState,
  createDefaultAgentState,
  generateAuditId,
  generateCascadeRuleId,
} from './types';
import { getConfig } from './config';

const KILL_STATE_FILE = 'kill-state.json';
const AUDIT_FILE = 'audit.jsonl';
const CASCADE_RULES_FILE = 'cascade-rules.json';

class KillStateFileStore extends BaseFileStore<KillState> {
  constructor(dataDir: string) {
    super({ domain: 'KILL-STATE', fileName: KILL_STATE_FILE, dataDir, createIfMissing: true });
  }
  protected createDefault(): KillState { return createDefaultKillState(); }
  getData(): KillState { return this.getRaw() ?? createDefaultKillState(); }
}

class CascadeRulesFileStore extends BaseFileStore<CascadeRule[]> {
  constructor(dataDir: string) {
    super({ domain: 'CASCADE-RULES', fileName: CASCADE_RULES_FILE, dataDir, createIfMissing: true });
  }
  protected createDefault(): CascadeRule[] { return []; }
  getData(): CascadeRule[] { return this.getRaw() ?? []; }
}

let stateStore: KillStateFileStore | null = null;
let cascadeStore: CascadeRulesFileStore | null = null;
let _dataDir: string = '';

export function getDataDir(): string { return _dataDir; }

export function initStores(dir: string): void {
  _dataDir = dir;
  stateStore = new KillStateFileStore(dir);
  cascadeStore = new CascadeRulesFileStore(dir);
}

function getStateStore(): KillStateFileStore {
  if (!stateStore) throw new Error('KillSwitch state store not initialized');
  return stateStore;
}

function getCascadeStore(): CascadeRulesFileStore {
  if (!cascadeStore) throw new Error('KillSwitch cascade store not initialized');
  return cascadeStore;
}

export function readState(): KillState {
  return getStateStore().getData();
}

export async function writeState(state: KillState): Promise<boolean> {
  return getStateStore().doWriteWithMutex(state);
}

export async function updateState(mutator: (state: KillState) => void): Promise<KillState | null> {
  const state = readState();
  try {
    mutator(state);
  } catch {
    return null;
  }
  if (await writeState(state)) return state;
  return null;
}

export function ensureAgentExists(agentId: string): void {
  const state = readState();
  if (!state.agents[agentId]) {
    state.agents[agentId] = createDefaultAgentState(agentId);
    getStateStore().doAtomicWrite(state);
  }
}

export function getAgentState(agentId: string): AgentKillState {
  const state = readState();
  if (!state.agents[agentId]) {
    state.agents[agentId] = createDefaultAgentState(agentId);
    getStateStore().doAtomicWrite(state);
  }
  return state.agents[agentId];
}

export async function appendAudit(entry: Omit<AuditEntry, 'id'>): Promise<string> {
  const id = generateAuditId();
  const fullEntry: AuditEntry = { id, ...entry } as AuditEntry;
  const auditPath = join(_dataDir, AUDIT_FILE);
  try {
    if (!existsSync(auditPath)) {
      const dir = join(_dataDir);
      if (!existsSync(dir)) {
        const { mkdirSync } = require('fs');
        mkdirSync(dir, { recursive: true });
      }
    }
    writeFileSync(auditPath, JSON.stringify(fullEntry) + '\n', { flag: 'as', encoding: 'utf-8' });
    trimAuditLog();
  } catch (err) {
    // audit write failure — non-critical
  }
  return id;
}

function trimAuditLog(): void {
  const cfg = getConfig();
  const auditPath = join(_dataDir, AUDIT_FILE);
  try {
    const content = readFileSync(auditPath, 'utf-8');
    if (!content) return;
    const lines = content.split('\n').filter(Boolean);
    if (lines.length > cfg.auditMaxEntries) {
      const trimmed = lines.slice(lines.length - cfg.auditMaxEntries).join('\n') + '\n';
      const tmpPath = auditPath + '.tmp';
      writeFileSync(tmpPath, trimmed, 'utf-8');
      if (existsSync(auditPath)) unlinkSync(auditPath);
      renameSync(tmpPath, auditPath);
    }
  } catch {
    // audit file doesn't exist yet — ok
  }
}

export function readAuditLog(limit: number = 100, offset: number = 0): { entries: AuditEntry[]; total: number } {
  const auditPath = join(_dataDir, AUDIT_FILE);
  try {
    const content = readFileSync(auditPath, 'utf-8');
    if (!content) return { entries: [], total: 0 };
    const lines = content.split('\n').filter(Boolean);
    const total = lines.length;
    const startIdx = Math.max(0, total - offset - limit);
    const endIdx = Math.max(0, total - offset);
    const sliced = lines.slice(startIdx, endIdx);
    const entries: AuditEntry[] = [];
    for (const line of sliced) {
      try {
        const parsed = JSON.parse(line);
        const result = AuditEntrySchema.safeParse(parsed);
        if (result.success) entries.push(result.data);
      } catch {
        // skip malformed lines
      }
    }
    return { entries, total };
  } catch {
    return { entries: [], total: 0 };
  }
}

export function readCascadeRules(): CascadeRule[] {
  return getCascadeStore().getData();
}

export async function writeCascadeRules(rules: CascadeRule[]): Promise<boolean> {
  return getCascadeStore().doWriteWithMutex(rules);
}

export async function addCascadeRule(rule: Omit<CascadeRule, 'id'>): Promise<CascadeRule> {
  const rules = readCascadeRules();
  const full: CascadeRule = { ...rule, id: generateCascadeRuleId() };
  if (hasCycle(rules, full)) {
    throw new Error('Cascade rule rejected: circular dependency detected');
  }
  rules.push(full);
  await writeCascadeRules(rules);
  return full;
}

export async function removeCascadeRule(id: string): Promise<boolean> {
  const rules = readCascadeRules();
  const idx = rules.findIndex(r => r.id === id);
  if (idx === -1) return false;
  rules.splice(idx, 1);
  await writeCascadeRules(rules);
  return true;
}

export function hasCycle(existing: CascadeRule[], newRule: CascadeRule): boolean {
  const allRules = [...existing, newRule];
  const graph = new Map<string, string[]>();
  for (const rule of allRules) {
    if (!graph.has(rule.triggerAgentId)) graph.set(rule.triggerAgentId, []);
    for (const target of rule.targetAgentIds) {
      const neighbors = graph.get(rule.triggerAgentId)!;
      if (!neighbors.includes(target)) neighbors.push(target);
    }
  }
  const visited = new Set<string>();
  const inStack = new Set<string>();
  function dfs(node: string, depth: number): boolean {
    if (inStack.has(node)) return true;
    if (visited.has(node)) return false;
    if (depth > (newRule.maxHops || 3)) return false;
    visited.add(node);
    inStack.add(node);
    const neighbors = graph.get(node) || [];
    for (const next of neighbors) {
      if (dfs(next, depth + 1)) return true;
    }
    inStack.delete(node);
    return false;
  }
  for (const key of graph.keys()) {
    if (!visited.has(key)) {
      if (dfs(key, 0)) return true;
    }
  }
  return false;
}

export function resetStores(): void {
  getStateStore().invalidateCache();
  getCascadeStore().invalidateCache();
  getStateStore().reset();
  getCascadeStore().reset();
}
