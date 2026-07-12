import * as yaml from 'js-yaml';
import { FlowSchema, type Flow } from './types';
import { ApiError } from '../lib/ApiError';
import { logger } from '../observability/logger';

const TAG = 'ORCH_PARSE';

export function parseYamlFlow(content: string, flowId?: string): Flow {
  let raw: unknown;
  try {
    raw = yaml.load(content);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error(TAG, `YAML parse error for flow ${flowId || 'unknown'}`, { error: msg });
    throw ApiError.badRequest(`Invalid YAML: ${msg}`);
  }

  if (!raw || typeof raw !== 'object') {
    throw ApiError.badRequest('YAML content must be a mapping (key-value)');
  }

  const obj = raw as Record<string, unknown>;
  if (flowId && !obj.id) {
    obj.id = flowId;
  }

  const parsed = FlowSchema.safeParse(obj);
  if (!parsed.success) {
    const errors = parsed.error.flatten();
    logger.error(TAG, `Flow validation failed for ${obj.id || 'unknown'}`, errors);
    throw ApiError.validationFailed(parsed.error);
  }

  const flow = parsed.data;
  flow.created_at = flow.created_at || new Date().toISOString();
  flow.updated_at = new Date().toISOString();

  return flow;
}

export interface DAGNode {
  stepId: string;
  dependencies: string[];
  dependents: string[];
  depth: number;
}

export interface DAGResult {
  nodes: Map<string, DAGNode>;
  orderedSteps: string[];
  layers: string[][];
}

export function buildDAG(flow: Flow): DAGResult {
  const nodes = new Map<string, DAGNode>();
  const stepIds = new Set(flow.steps.map(s => s.id));

  for (const step of flow.steps) {
    const deps: string[] = [];
    for (const dep of step.depends_on) {
      if (!stepIds.has(dep)) {
        throw ApiError.badRequest(
          `Step '${step.id}' depends on '${dep}' which does not exist in flow '${flow.id}'`
        );
      }
      deps.push(dep);
    }
    nodes.set(step.id, { stepId: step.id, dependencies: deps, dependents: [], depth: 0 });
  }

  for (const [, node] of nodes) {
    for (const dep of node.dependencies) {
      const depNode = nodes.get(dep);
      if (depNode) {
        depNode.dependents.push(node.stepId);
      }
    }
  }

  const orderedSteps: string[] = [];
  const visited = new Set<string>();
  const inProgress = new Set<string>();

  function visit(stepId: string): void {
    if (inProgress.has(stepId)) {
      const cycle = [stepId];
      for (const s of inProgress) {
        if (s !== stepId) cycle.push(s);
      }
      cycle.push(stepId);
      throw ApiError.badRequest(
        `Circular dependency detected in flow '${flow.id}': ${cycle.join(' → ')}`
      );
    }
    if (visited.has(stepId)) return;

    inProgress.add(stepId);
    const node = nodes.get(stepId)!;
    for (const dep of node.dependencies) {
      visit(dep);
    }
    inProgress.delete(stepId);
    visited.add(stepId);
    orderedSteps.push(stepId);
  }

  for (const step of flow.steps) {
    if (!visited.has(step.id)) {
      visit(step.id);
    }
  }

  const layers: string[][] = [];
  const remaining = new Set(orderedSteps);
  while (remaining.size > 0) {
    const layer: string[] = [];
    for (const stepId of remaining) {
      const node = nodes.get(stepId)!;
      if (node.dependencies.every(d => !remaining.has(d))) {
        layer.push(stepId);
      }
    }
    for (const stepId of layer) {
      remaining.delete(stepId);
    }
    layers.push(layer);
    if (layer.length === 0 && remaining.size > 0) {
      throw ApiError.badRequest(`Cycle detected in flow '${flow.id}' — topological sort impossible`);
    }
  }

  for (const [i, stepId] of orderedSteps.entries()) {
    nodes.get(stepId)!.depth = i;
  }

  return { nodes, orderedSteps, layers };
}

export function validateFlow(flow: Flow): string[] {
  const warnings: string[] = [];
  const stepIds = new Set(flow.steps.map(s => s.id));

  for (const step of flow.steps) {
    if (step.fallback_step && !stepIds.has(step.fallback_step)) {
      warnings.push(`Step '${step.id}' references undefined fallback_step '${step.fallback_step}'`);
    }
    if (step.depends_on.length === 0 && step !== flow.steps[0] && flow.steps.indexOf(step) > 0) {
      warnings.push(`Step '${step.id}' has no dependencies — will run in parallel with all root steps`);
    }
    if (step.timeout < 1000) {
      warnings.push(`Step '${step.id}' timeout ${step.timeout}ms is very low (< 1s)`);
    }
    if (step.retry > 5) {
      warnings.push(`Step '${step.id}' retry count ${step.retry} is high. Consider reducing to ≤ 5.`);
    }
  }

  if (flow.steps.length > 50) {
    warnings.push(`Flow has ${flow.steps.length} steps. Consider splitting into multiple flows.`);
  }

  return warnings;
}
