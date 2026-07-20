import { randomUUID } from 'node:crypto';
import { SandboxConfig, DEFAULT_SANDBOX_CONFIG, SandboxViolation, SandboxViolationType } from './sandbox-types';
import { ShieldEngine } from '../../shields/shield-engine';

export interface AgentSandboxState {
  agentId: string;
  config: SandboxConfig;
  violations: SandboxViolation[];
}

const store = new Map<string, AgentSandboxState>();

export function getSandboxState(agentId: string): AgentSandboxState {
  let state = store.get(agentId);
  if (!state) {
    state = {
      agentId,
      config: { ...DEFAULT_SANDBOX_CONFIG },
      violations: [],
    };
    store.set(agentId, state);
  }
  return state;
}

export function setSandboxConfig(agentId: string, config: Partial<SandboxConfig>): SandboxConfig {
  ShieldEngine.getInstance().checkSeal();
  const state = getSandboxState(agentId);
  state.config = { ...state.config, ...config };
  return state.config;
}

export function getSandboxConfig(agentId: string): SandboxConfig {
  return getSandboxState(agentId).config;
}

export function recordViolation(
  agentId: string,
  type: SandboxViolationType,
  detail: string,
  toolName: string,
): SandboxViolation {
  const state = getSandboxState(agentId);
  const violation: SandboxViolation = {
    id: randomUUID().slice(0, 8),
    agentId,
    type,
    detail,
    toolName,
    timestamp: new Date().toISOString(),
  };
  state.violations.push(violation);
  return violation;
}

export function getViolations(agentId?: string): SandboxViolation[] {
  if (agentId) {
    return getSandboxState(agentId).violations;
  }
  const all: SandboxViolation[] = [];
  for (const [, state] of store) {
    all.push(...state.violations);
  }
  return all.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export function getAllAgentStates(): AgentSandboxState[] {
  return Array.from(store.values());
}

export function resetStore(): void {
  ShieldEngine.getInstance().checkSeal();
  store.clear();
}
