import { existsSync, readFileSync, writeFileSync, copyFileSync, renameSync, mkdirSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import {
  Policy, PolicyViolation, PolicyEvaluation,
  POLICY_CATEGORIES, POLICY_FILE, POLICY_VIOLATIONS_FILE, MAX_VIOLATIONS,
  generatePolicyId, generateViolationId,
} from './types';

const DATA_DIR = join(homedir(), '.business-os', 'config');
const POLICY_PATH = join(DATA_DIR, POLICY_FILE);
const VIOLATIONS_PATH = join(DATA_DIR, POLICY_VIOLATIONS_FILE);
const POLICY_TMP = POLICY_PATH + '.tmp';
const VIOLATIONS_TMP = VIOLATIONS_PATH + '.tmp';
const POLICY_BAK = POLICY_PATH + '.bak';
const VIOLATIONS_BAK = VIOLATIONS_PATH + '.bak';

function log(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  console.error(`[${ts}] [POLICY] [${level}] ${msg}${extraStr}`);
}

class Mutex {
  private queue: (() => void)[] = [];
  private locked = false;

  async acquire(): Promise<void> {
    if (!this.locked) {
      this.locked = true;
      return;
    }
    return new Promise<void>((resolve) => {
      this.queue.push(() => {
        this.locked = true;
        resolve();
      });
    });
  }

  release(): void {
    if (this.queue.length > 0) {
      const next = this.queue.shift()!;
      next();
    } else {
      this.locked = false;
    }
  }
}

const policyMutex = new Mutex();
const violationMutex = new Mutex();

function ensureDataDir(): void {
  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadFromDisk<T>(filePath: string, backupPath: string, label: string): T[] {
  if (!existsSync(filePath)) {
    return [];
  }
  try {
    const raw = readFileSync(filePath, 'utf-8').trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      log('ERROR', `${label} file is not an array, resetting`);
      return [];
    }
    return parsed as T[];
  } catch (err) {
    log('ERROR', `Failed to parse ${label} file`, { error: err instanceof Error ? err.message : 'Unknown' });
    if (existsSync(backupPath)) {
      try {
        const raw = readFileSync(backupPath, 'utf-8').trim();
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          log('WARN', `Recovered ${label} from backup`);
          return parsed as T[];
        }
      } catch {
        log('ERROR', `Backup also corrupt for ${label}`);
      }
    }
    return [];
  }
}

function atomicWrite(filePath: string, tmpPath: string, backupPath: string, data: unknown): boolean {
  try {
    ensureDataDir();
    const str = JSON.stringify(data, null, 2);
    if (existsSync(filePath)) {
      copyFileSync(filePath, backupPath);
    }
    writeFileSync(tmpPath, str, 'utf-8');
    renameSync(tmpPath, filePath);
    return true;
  } catch (err) {
    log('ERROR', `Failed to write ${filePath}`, { error: err instanceof Error ? err.message : 'Unknown' });
    return false;
  }
}

let policiesCache: Policy[] | null = null;
let violationsCache: PolicyViolation[] | null = null;

export function getAllPolicies(): Policy[] {
  if (policiesCache) return policiesCache;
  policiesCache = loadFromDisk<Policy>(POLICY_PATH, POLICY_BAK, 'policies');
  return policiesCache;
}

export function getPolicy(id: string): Policy | undefined {
  return getAllPolicies().find(p => p.id === id);
}

export function getPoliciesByCategory(category: string): Policy[] {
  return getAllPolicies().filter(p => p.category === category);
}

export function getEnabledPolicies(): Policy[] {
  return getAllPolicies().filter(p => p.enabled);
}

export function getPoliciesForAgent(agentId: string): Policy[] {
  return getEnabledPolicies().filter(p => p.scope === 'all' || p.scope.includes(agentId));
}

export async function createPolicy(data: {
  category: Policy['category'];
  name: string;
  description: string;
  severity: Policy['severity'];
  action: Policy['action'];
  scope?: 'all' | string[];
  enabled?: boolean;
}): Promise<Policy | null> {
  await policyMutex.acquire();
  try {
    const policies = getAllPolicies();
    const now = new Date().toISOString();
    const policy: Policy = {
      id: generatePolicyId(),
      category: data.category,
      name: data.name,
      description: data.description,
      severity: data.severity,
      action: data.action,
      scope: data.scope ?? 'all',
      enabled: data.enabled ?? true,
      createdAt: now,
      updatedAt: now,
    };
    policies.push(policy);
    if (atomicWrite(POLICY_PATH, POLICY_TMP, POLICY_BAK, policies)) {
      policiesCache = policies;
      return policy;
    }
    return null;
  } finally {
    policyMutex.release();
  }
}

export async function updatePolicy(id: string, updates: Partial<Omit<Policy, 'id' | 'createdAt'>>): Promise<Policy | null> {
  await policyMutex.acquire();
  try {
    const policies = getAllPolicies();
    const idx = policies.findIndex(p => p.id === id);
    if (idx === -1) return null;
    policies[idx] = {
      ...policies[idx],
      ...updates,
      id,
      createdAt: policies[idx].createdAt,
      updatedAt: new Date().toISOString(),
    };
    if (atomicWrite(POLICY_PATH, POLICY_TMP, POLICY_BAK, policies)) {
      policiesCache = policies;
      return policies[idx];
    }
    return null;
  } finally {
    policyMutex.release();
  }
}

export async function togglePolicy(id: string, enabled: boolean): Promise<Policy | null> {
  return updatePolicy(id, { enabled });
}

export async function deletePolicy(id: string): Promise<boolean> {
  await policyMutex.acquire();
  try {
    const policies = getAllPolicies();
    const idx = policies.findIndex(p => p.id === id);
    if (idx === -1) return false;
    policies.splice(idx, 1);
    if (atomicWrite(POLICY_PATH, POLICY_TMP, POLICY_BAK, policies)) {
      policiesCache = policies;
      return true;
    }
    return false;
  } finally {
    policyMutex.release();
  }
}

export async function seedPolicies(seedData: Omit<Policy, 'id' | 'createdAt' | 'updatedAt'>[]): Promise<number> {
  await policyMutex.acquire();
  try {
    const existing = getAllPolicies();
    if (existing.length === 0) {
      const now = new Date().toISOString();
      const policies: Policy[] = seedData.map((s, i) => ({
        ...s,
        id: `pol-seed-${String(i + 1).padStart(3, '0')}`,
        createdAt: now,
        updatedAt: now,
      }));
      if (atomicWrite(POLICY_PATH, POLICY_TMP, POLICY_BAK, policies)) {
        policiesCache = policies;
        log('INFO', `Seeded ${policies.length} policies`);
        return policies.length;
      }
      return 0;
    }

    const existingIds = new Set(existing.map(p => p.id));
    const now = new Date().toISOString();
    const toAdd: Policy[] = [];

    for (let i = 0; i < seedData.length; i++) {
      const expectedId = `pol-seed-${String(i + 1).padStart(3, '0')}`;
      if (!existingIds.has(expectedId)) {
        toAdd.push({
          ...seedData[i],
          id: expectedId,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    if (toAdd.length === 0) {
      log('INFO', `All ${existing.length} policies already up to date`);
      return 0;
    }

    const merged = [...existing, ...toAdd].sort((a, b) => a.id.localeCompare(b.id));
    if (atomicWrite(POLICY_PATH, POLICY_TMP, POLICY_BAK, merged)) {
      policiesCache = merged;
      log('INFO', `Added ${toAdd.length} missing policies (now ${merged.length} total)`);
      return toAdd.length;
    }
    return 0;
  } finally {
    policyMutex.release();
  }
}

export async function resetPolicies(): Promise<boolean> {
  await policyMutex.acquire();
  try {
    policiesCache = null;
    violationsCache = null;
    if (existsSync(POLICY_PATH)) {
      renameSync(POLICY_PATH, POLICY_PATH + '.reset.' + Date.now());
    }
    if (existsSync(VIOLATIONS_PATH)) {
      renameSync(VIOLATIONS_PATH, VIOLATIONS_PATH + '.reset.' + Date.now());
    }
    return true;
  } finally {
    policyMutex.release();
  }
}

export function getAllViolations(): PolicyViolation[] {
  if (violationsCache) return violationsCache;
  violationsCache = loadFromDisk<PolicyViolation>(VIOLATIONS_PATH, VIOLATIONS_BAK, 'violations');
  return violationsCache;
}

export function getViolationsForAgent(agentId: string, limit = 50): PolicyViolation[] {
  return getAllViolations()
    .filter(v => v.agentId === agentId)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, limit);
}

export function getViolationsByPolicy(policyId: string, limit = 50): PolicyViolation[] {
  return getAllViolations()
    .filter(v => v.policyId === policyId)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, limit);
}

export async function recordViolation(violation: PolicyViolation): Promise<boolean> {
  await violationMutex.acquire();
  try {
    const violations = getAllViolations();
    violations.push(violation);
    while (violations.length > MAX_VIOLATIONS) {
      violations.shift();
    }
    if (atomicWrite(VIOLATIONS_PATH, VIOLATIONS_TMP, VIOLATIONS_BAK, violations)) {
      violationsCache = violations;
      return true;
    }
    return false;
  } finally {
    violationMutex.release();
  }
}

export async function recordEvaluation(evaluation: PolicyEvaluation, violations: PolicyViolation[]): Promise<boolean> {
  const logged = await Promise.all(violations.map(v => recordViolation(v)));
  return logged.every(Boolean);
}

export function getViolationsCount(): number {
  return getAllViolations().length;
}

export function getViolationsByCategory(category: string, limit = 100): PolicyViolation[] {
  return getAllViolations()
    .filter(v => v.category === category)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, limit);
}

export function getViolationsBySeverity(severity: string, limit = 100): PolicyViolation[] {
  return getAllViolations()
    .filter(v => v.severity === severity)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, limit);
}

export async function clearViolations(): Promise<boolean> {
  await violationMutex.acquire();
  try {
    violationsCache = [];
    if (atomicWrite(VIOLATIONS_PATH, VIOLATIONS_TMP, VIOLATIONS_BAK, [])) {
      return true;
    }
    return false;
  } finally {
    violationMutex.release();
  }
}

export function health() {
  const policies = getAllPolicies();
  const violations = getAllViolations();
  const enabledCount = policies.filter(p => p.enabled).length;
  return {
    ok: true,
    policyCount: policies.length,
    enabledCount,
    disabledCount: policies.length - enabledCount,
    byCategory: POLICY_CATEGORIES.reduce((acc, cat) => {
      acc[cat] = policies.filter(p => p.category === cat).length;
      return acc;
    }, {} as Record<string, number>),
    violationCount: violations.length,
    recentViolations: violations.slice(-10).map(v => ({
      id: v.id,
      policyName: v.policyName,
      agentId: v.agentId,
      outcome: v.outcome,
      timestamp: v.timestamp,
    })),
  };
}
