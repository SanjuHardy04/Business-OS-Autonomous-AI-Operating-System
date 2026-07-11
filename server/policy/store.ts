import { logger } from '../observability/logger';
import { existsSync, renameSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { BaseFileStore } from '../lib/BaseFileStore';
import {
  Policy, PolicyViolation, PolicyEvaluation,
  POLICY_CATEGORIES, POLICY_FILE, POLICY_VIOLATIONS_FILE, MAX_VIOLATIONS,
  generatePolicyId, generateViolationId,
} from './types';

function storeLog(level: string, msg: string, extra?: unknown) {
  const ts = new Date().toISOString();
  const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
  logger.error('policy', `[${ts}] [${level}] ${msg}${extraStr}`);
}

class PolicyStore extends BaseFileStore<Policy[]> {
  constructor() { super({ domain: 'POLICY', fileName: POLICY_FILE }); }
  protected createDefault(): Policy[] { return []; }
  getAll(): Policy[] { return this.getRaw() ?? []; }
}

class ViolationsStore extends BaseFileStore<PolicyViolation[]> {
  constructor() { super({ domain: 'POLICY', fileName: POLICY_VIOLATIONS_FILE }); }
  protected createDefault(): PolicyViolation[] { return []; }
  getAll(): PolicyViolation[] { return this.getRaw() ?? []; }
}

const policyStore = new PolicyStore();
const violationsStore = new ViolationsStore();

export function getAllPolicies(): Policy[] {
  return policyStore.getAll().map(p => structuredClone(p));
}

export function getPolicy(id: string): Policy | undefined {
  const found = getAllPolicies().find(p => p.id === id);
  return found ? structuredClone(found) : undefined;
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
  if (await policyStore.doWriteWithMutex(policies)) {
    return policy;
  }
  return null;
}

export async function updatePolicy(id: string, updates: Partial<Omit<Policy, 'id' | 'createdAt'>>): Promise<Policy | null> {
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
  if (await policyStore.doWriteWithMutex(policies)) {
    return policies[idx];
  }
  return null;
}

export async function togglePolicy(id: string, enabled: boolean): Promise<Policy | null> {
  return updatePolicy(id, { enabled });
}

export async function deletePolicy(id: string): Promise<boolean> {
  const policies = getAllPolicies();
  const idx = policies.findIndex(p => p.id === id);
  if (idx === -1) return false;
  policies.splice(idx, 1);
  return policyStore.doWriteWithMutex(policies);
}

export async function seedPolicies(seedData: Omit<Policy, 'id' | 'createdAt' | 'updatedAt'>[]): Promise<number> {
  const existing = getAllPolicies();
  if (existing.length === 0) {
    const now = new Date().toISOString();
    const policies: Policy[] = seedData.map((s, i) => ({
      ...s,
      id: `pol-seed-${String(i + 1).padStart(3, '0')}`,
      createdAt: now,
      updatedAt: now,
    }));
    if (policyStore.doAtomicWrite(policies)) {
      policyStore.invalidateCache();
      storeLog('INFO', `Seeded ${policies.length} policies`);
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
    storeLog('INFO', `All ${existing.length} policies already up to date`);
    return 0;
  }

  const merged = [...existing, ...toAdd].sort((a, b) => a.id.localeCompare(b.id));
  if (policyStore.doAtomicWrite(merged)) {
    policyStore.invalidateCache();
    storeLog('INFO', `Added ${toAdd.length} missing policies (now ${merged.length} total)`);
    return toAdd.length;
  }
  return 0;
}

export async function resetPolicies(): Promise<boolean> {
  policyStore.reset();
  violationsStore.reset();
  return true;
}

export function getAllViolations(): PolicyViolation[] {
  return violationsStore.getAll();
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
  const violations = getAllViolations();
  violations.push(violation);
  while (violations.length > MAX_VIOLATIONS) {
    violations.shift();
  }
  return violationsStore.doWriteWithMutex(violations);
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
  violationsStore.doAtomicWrite([]);
  violationsStore.invalidateCache();
  return true;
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
