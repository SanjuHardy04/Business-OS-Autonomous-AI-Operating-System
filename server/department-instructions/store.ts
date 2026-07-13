import { BaseFileStore } from '../lib/BaseFileStore';
import {
  DepartmentInstruction, CreateInstruction, UpdateInstruction,
  Department, DEPARTMENTS, SECTION_NAMES,
  INSTRUCTIONS_FILE_PREFIX, INSTRUCTIONS_REGISTRY_FILE,
  generateInstructionId, generateVersion,
  calculateQualityScore, getScoreColor, MIN_DEPLOY_SCORE,
  sectionLabel, GUARDRAIL_INFO,
} from './types';
import { getConfig } from './config';
import { logger } from '../observability/logger';

function log(level: string, msg: string, extra?: unknown): void {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('dept-instructions', `[${ts}] [${level}] ${msg}${extraStr}`);
}

class InstructionFileStore extends BaseFileStore<DepartmentInstruction | null> {
  private readonly dept: Department;

  constructor(dept: Department, dataDir: string) {
    super({
      domain: 'DEPT-INSTRUCTIONS',
      fileName: `${INSTRUCTIONS_FILE_PREFIX}${dept}.json`,
      dataDir,
      createIfMissing: false,
    });
    this.dept = dept;
  }

  protected createDefault(): DepartmentInstruction | null {
    return null;
  }

  getInstruction(): DepartmentInstruction | null {
    return this.getRaw();
  }

  async saveInstruction(inst: DepartmentInstruction): Promise<boolean> {
    const ok = await this.doWriteWithMutex(inst);
    if (ok) this.cache = inst;
    return ok;
  }
}

class RegistryFileStore extends BaseFileStore<RegistryEntry[]> {
  constructor(dataDir: string) {
    super({
      domain: 'INSTRUCTIONS-REGISTRY',
      fileName: INSTRUCTIONS_REGISTRY_FILE,
      dataDir,
      createIfMissing: true,
    });
  }

  protected createDefault(): RegistryEntry[] {
    return [];
  }

  getData(): RegistryEntry[] {
    return this.getRaw() ?? [];
  }
}

export interface RegistryEntry {
  department: Department;
  currentVersion: string;
  qualityScore: number;
  scoreColor: string;
  guardrailsActive: number;
  guardrailsTotal: number;
  tokensUsed: number;
  tokenBudget: number;
  testPassRate: number;
  testTotal: number;
  deployedAt: string | null;
  updatedAt: string;
  staleDays: number;
}

interface StoreState {
  stores: Map<Department, InstructionFileStore>;
  registry: RegistryFileStore | null;
  dataDir: string;
  initialized: boolean;
}

const state: StoreState = {
  stores: new Map(),
  registry: null,
  dataDir: '',
  initialized: false,
};

function getStore(dept: Department): InstructionFileStore {
  const store = state.stores.get(dept);
  if (!store) throw new Error(`Store not initialized for department: ${dept}`);
  return store;
}

function getRegistry(): RegistryFileStore {
  if (!state.registry) throw new Error('Registry store not initialized');
  return state.registry;
}

export function initStores(dataDir: string): void {
  state.dataDir = dataDir;
  for (const dept of DEPARTMENTS) {
    state.stores.set(dept, new InstructionFileStore(dept, dataDir));
  }
  state.registry = new RegistryFileStore(dataDir);
  state.initialized = true;
  log('INFO', `Initialized stores for ${DEPARTMENTS.length} departments`);
}

export function resetStores(): void {
  for (const store of state.stores.values()) {
    store.invalidateCache();
    store.reset();
  }
  if (state.registry) {
    state.registry.invalidateCache();
    state.registry.reset();
  }
  state.initialized = false;
  log('INFO', 'All instruction stores reset');
}

function computeQualityScore(inst: DepartmentInstruction): number {
  const activeSections = Object.entries(inst.sections)
    .filter(([_, s]) => s.enabled && s.value.trim().length > 0).length;
  const guardrailCount = inst.guardrails.length;
  const totalTokens = Object.values(inst.sections)
    .reduce((sum, s) => sum + (s.tokens || 0), 0);
  const stability = inst.createdAt === inst.updatedAt ? 0 : 30;

  return calculateQualityScore({
    completenss: activeSections,
    guardrails: guardrailCount,
    tokenEff: totalTokens,
    testRate: inst.testResults.total > 0
      ? inst.testResults.passed / inst.testResults.total
      : 0,
    stability,
  });
}

function computeTokens(content: string): number {
  return Math.ceil(content.length / 4);
}

function createInstructionFromData(
  dept: Department,
  data: CreateInstruction,
  previous?: DepartmentInstruction,
): DepartmentInstruction {
  const now = new Date().toISOString();
  const version = previous ? generateVersion(previous.version) : 'v1.0';
  const sections: Record<string, { value: string; tokens: number; enabled: boolean }> = {};

  for (const name of SECTION_NAMES) {
    const existing = data.sections[name];
    const prevSection = previous?.sections[name];
    sections[name] = {
      value: existing?.value ?? prevSection?.value ?? '',
      tokens: computeTokens(existing?.value ?? prevSection?.value ?? ''),
      enabled: existing?.enabled ?? prevSection?.enabled ?? true,
    };
  }

  const inst: DepartmentInstruction = {
    department: dept,
    sections,
    version,
    previousVersion: previous?.version ?? null,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
    author: 'founder',
    migrationNotes: data.migrationNotes || '',
    qualityScore: 0,
    guardrails: data.guardrails ?? previous?.guardrails ?? [],
    tokenBudget: data.tokenBudget ?? previous?.tokenBudget ?? 3000,
    testResults: previous?.testResults ?? { total: 0, passed: 0, lastRun: null },
    deployedAt: null,
  };

  inst.qualityScore = computeQualityScore(inst);
  return inst;
}

export function getInstruction(dept: Department): DepartmentInstruction | null {
  return getStore(dept).getInstruction();
}

export function getAllInstructions(): DepartmentInstruction[] {
  const results: DepartmentInstruction[] = [];
  for (const dept of DEPARTMENTS) {
    const inst = getInstruction(dept);
    if (inst) results.push(inst);
  }
  return results;
}

export async function createInstruction(data: CreateInstruction): Promise<DepartmentInstruction | null> {
  const existing = getInstruction(data.department);
  if (existing && existing.deployedAt !== null) {
    const inst = createInstructionFromData(data.department, data, existing);
    if (await getStore(data.department).saveInstruction(inst)) {
      await updateRegistry();
      log('INFO', `Created instruction ${inst.version} for ${data.department}`);
      return inst;
    }
    return null;
  }

  const inst = createInstructionFromData(data.department, data, existing ?? undefined);
  if (await getStore(data.department).saveInstruction(inst)) {
    await updateRegistry();
    log('INFO', `Created initial ${inst.version} for ${data.department}`);
    return inst;
  }
  return null;
}

export async function updateInstruction(
  dept: Department,
  updates: UpdateInstruction,
): Promise<DepartmentInstruction | null> {
  const existing = getInstruction(dept);
  if (!existing) return null;

  const now = new Date().toISOString();
  const version = generateVersion(existing.version);

  const sections = { ...existing.sections };
  if (updates.sections) {
    for (const [name, content] of Object.entries(updates.sections)) {
      const sn = name as any;
      sections[sn] = {
        value: content.value,
        tokens: computeTokens(content.value),
        enabled: content.enabled,
      };
    }
  }

  const updated: DepartmentInstruction = {
    ...existing,
    sections,
    version,
    previousVersion: existing.version,
    updatedAt: now,
    guardrails: updates.guardrails ?? existing.guardrails,
    tokenBudget: updates.tokenBudget ?? existing.tokenBudget,
    migrationNotes: updates.migrationNotes ?? existing.migrationNotes,
    deployedAt: null,
  };

  updated.qualityScore = computeQualityScore(updated);

  if (await getStore(dept).saveInstruction(updated)) {
    await updateRegistry();
    log('INFO', `Updated ${dept} to ${updated.version} (score: ${updated.qualityScore})`);
    return updated;
  }
  return null;
}

export async function deployInstruction(dept: Department): Promise<DepartmentInstruction | null> {
  const existing = getInstruction(dept);
  if (!existing) return null;
  if (existing.deployedAt) {
    log('WARN', `${dept} ${existing.version} already deployed at ${existing.deployedAt}`);
    return existing;
  }
  if (existing.qualityScore < MIN_DEPLOY_SCORE) {
    log('WARN', `Cannot deploy ${dept} ${existing.version}: score ${existing.qualityScore} < ${MIN_DEPLOY_SCORE}`);
    return null;
  }

  const now = new Date().toISOString();
  const deployed: DepartmentInstruction = { ...existing, deployedAt: now };
  if (await getStore(dept).saveInstruction(deployed)) {
    await updateRegistry();
    log('INFO', `Deployed ${dept} ${deployed.version}`);
    return deployed;
  }
  return null;
}

export async function rollbackInstruction(dept: Department): Promise<DepartmentInstruction | null> {
  const existing = getInstruction(dept);
  if (!existing || !existing.previousVersion) return null;

  const prevVersion = existing.previousVersion;
  const rolled: DepartmentInstruction = {
    ...existing,
    version: prevVersion,
    previousVersion: existing.version,
    updatedAt: new Date().toISOString(),
    deployedAt: null,
  };

  if (await getStore(dept).saveInstruction(rolled)) {
    await updateRegistry();
    log('INFO', `Rolled back ${dept} to ${prevVersion}`);
    return rolled;
  }
  return null;
}

export async function recordTestResults(
  dept: Department,
  total: number,
  passed: number,
): Promise<DepartmentInstruction | null> {
  const existing = getInstruction(dept);
  if (!existing) return null;

  const updated: DepartmentInstruction = {
    ...existing,
    testResults: {
      total,
      passed,
      lastRun: new Date().toISOString(),
    },
  };
  updated.qualityScore = computeQualityScore(updated);

  if (await getStore(dept).saveInstruction(updated)) {
    await updateRegistry();
    return updated;
  }
  return null;
}

export function getDeployableCount(): number {
  let count = 0;
  for (const dept of DEPARTMENTS) {
    const inst = getInstruction(dept);
    if (inst && !inst.deployedAt && inst.qualityScore >= MIN_DEPLOY_SCORE) count++;
  }
  return count;
}

export function getStaleInstructions(): DepartmentInstruction[] {
  const now = Date.now();
  const warningMs = getConfig().staleDaysWarning * 86400000;
  return getAllInstructions().filter(inst => {
    if (!inst.deployedAt) return false;
    const age = now - new Date(inst.updatedAt).getTime();
    return age > warningMs;
  });
}

export function health(): Record<string, unknown> {
  const all = getAllInstructions();
  const deployed = all.filter(i => i.deployedAt);
  const stale = getStaleInstructions();
  const deployable = getDeployableCount();
  const avgScore = all.length > 0
    ? Math.round((all.reduce((s, i) => s + i.qualityScore, 0) / all.length) * 100) / 100
    : 0;

  return {
    ok: true,
    totalDepartments: DEPARTMENTS.length,
    withInstructions: all.length,
    deployed: deployed.length,
    deployable,
    staleCount: stale.length,
    avgScore,
    registryEntries: getRegistry().getData().length,
  };
}

export async function updateRegistry(): Promise<void> {
  const registry = getRegistry();
  const all = getAllInstructions();
  const entries: RegistryEntry[] = all.map(inst => {
    const activeGuardrails = inst.guardrails.length;
    const totalTokens = Object.values(inst.sections)
      .reduce((s, sec) => s + (sec.tokens || 0), 0);
    const passed = inst.testResults.passed || 0;
    const total = inst.testResults.total || 1;
    const staleDays = inst.deployedAt
      ? Math.floor((Date.now() - new Date(inst.updatedAt).getTime()) / 86400000)
      : 0;

    return {
      department: inst.department,
      currentVersion: inst.version,
      qualityScore: inst.qualityScore,
      scoreColor: getScoreColor(inst.qualityScore),
      guardrailsActive: activeGuardrails,
      guardrailsTotal: Object.keys(GUARDRAIL_INFO).length,
      tokensUsed: totalTokens,
      tokenBudget: inst.tokenBudget,
      testPassRate: Math.round((passed / total) * 100),
      testTotal: total,
      deployedAt: inst.deployedAt,
      updatedAt: inst.updatedAt,
      staleDays,
    };
  });

  if (registry.doAtomicWrite(entries)) {
    (registry as any).cache = entries;
  }
}

export function getRegistryData(): RegistryEntry[] {
  return getRegistry().getData();
}
