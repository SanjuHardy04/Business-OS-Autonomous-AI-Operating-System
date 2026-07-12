import { Hono } from 'hono';
import { createHandler, validateBody, paginationParams } from '../lib/BaseRouter';
import { founderOnly } from '../middleware/fortress';
import { ApiError } from '../lib/ApiError';
import { parseYamlFlow, validateFlow, buildDAG } from '../orchestrator/parser';
import { executeFlow, getActiveExecution, getActiveExecutions, cancelExecution, getQueueDepth, getActiveCount, getHealth, resumeFromCheckpoint } from '../orchestrator/engine';
import { setStores, CheckpointStoreInterface, HistoryStoreInterface } from '../orchestrator/engine';
import { FlowFileStore, HistoryFileStore, CheckpointStore } from '../orchestrator/store';
import { registerTrigger, unregisterTrigger, triggerManual, listTriggers, getTrigger, getTriggerHealth } from '../orchestrator/triggers';
import { FlowCreateSchema, FlowSchema } from '../orchestrator/types';
import type { Flow, FlowExecution, TriggerDefinition } from '../orchestrator/types';
import { logger } from '../observability/logger';

const TAG = 'ORCH_ROUTE';

const app = new Hono();

let flowStore: FlowFileStore;
let historyStore: HistoryFileStore;
let checkpointStore: CheckpointStore;

export function initOrchestrator(dataDir: string): void {
  flowStore = new FlowFileStore(dataDir);
  historyStore = new HistoryFileStore(dataDir);
  checkpointStore = new CheckpointStore(dataDir);
  setStores(checkpointStore, historyStore);

  // Load all flows and re-register triggers
  for (const flow of flowStore.listFlows()) {
    if (flow.trigger_on) {
      registerTrigger({
        type: 'event',
        pattern: flow.trigger_on,
        flowId: flow.id,
        enabled: flow.enabled,
        lastFired: null,
      }, flow);
    }
    if (flow.schedule) {
      registerTrigger({
        type: 'cron',
        pattern: flow.schedule,
        flowId: flow.id,
        enabled: flow.enabled,
        lastFired: null,
      }, flow);
    }
  }

  logger.info(TAG, `Orchestrator initialized with ${flowStore.listFlows().length} flows`);
}

// Health
app.get('/health', createHandler((c) => {
  return c.json({
    engine: getHealth(),
    triggers: getTriggerHealth(),
    flowStore: flowStore ? flowStore.health() : { status: 'not_initialized' },
    historyStore: historyStore ? historyStore.health() : { status: 'not_initialized' },
    queueDepth: getQueueDepth(),
    activeCount: getActiveCount(),
  });
}));

// Execution status
app.get('/executions/:runId', createHandler((c) => {
  const runId = c.req.param('runId')!;
  const active = getActiveExecution(runId);
  if (active) return c.json(active);

  const historical = historyStore ? historyStore.get(runId) : undefined;
  if (historical) return c.json(historical);

  throw ApiError.notFound('Execution', runId);
}));

// Execution history
app.get('/executions', createHandler((c) => {
  const { limit, offset } = paginationParams(c);
  const flowId = c.req.query('flowId') || undefined;
  const all = historyStore ? historyStore.list(flowId, limit) : [];
  return c.json({ executions: all, total: all.length, offset });
}));

// Cancel execution
app.post('/executions/:runId/cancel', createHandler((c) => {
  const runId = c.req.param('runId')!;
  const cancelled = cancelExecution(runId);
  if (!cancelled) throw ApiError.notFound('Active execution', runId);
  return c.json({ success: true, runId });
}));

// Flow CRUD
app.get('/', createHandler((c) => {
  const flows = flowStore.listFlows();
  return c.json({ flows, total: flows.length });
}));

app.get('/:id', createHandler((c) => {
  const id = c.req.param('id')!;
  const flow = flowStore.getFlow(id);
  if (!flow) throw ApiError.notFound('Flow', id);
  return c.json(flow);
}));

app.post('/', createHandler(async (c) => {
  const body = await validateBody(c, FlowCreateSchema);
  const now = new Date().toISOString();
  const flow: Flow = {
    ...body,
    description: body.description || '',
    max_runtime: body.max_runtime || 3600000,
    max_concurrent: body.max_concurrent || 1,
    tags: body.tags || [],
    enabled: true,
    created_at: now,
    updated_at: now,
  };

  const warnings = validateFlow(flow);
  buildDAG(flow);
  flowStore.saveFlow(flow);

  if (flow.trigger_on) {
    registerTrigger({
      type: 'event',
      pattern: flow.trigger_on,
      flowId: flow.id,
      enabled: true,
      lastFired: null,
    }, flow);
  }

  return c.json({ flow, warnings }, 201);
}));

app.put('/:id', createHandler(async (c) => {
  const id = c.req.param('id')!;
  const existing = flowStore.getFlow(id);
  if (!existing) throw ApiError.notFound('Flow', id);

  const body = await validateBody(c, FlowCreateSchema.partial());
  const updated: Flow = {
    ...existing,
    ...body,
    id,
    updated_at: new Date().toISOString(),
  };

  const warnings = validateFlow(updated);
  buildDAG(updated);
  flowStore.saveFlow(updated);

  return c.json({ flow: updated, warnings });
}));

app.delete('/:id', founderOnly, createHandler((c) => {
  const id = c.req.param('id')!;
  unregisterTrigger(id);
  const existed = flowStore.deleteFlow(id);
  if (!existed) throw ApiError.notFound('Flow', id);
  return c.json({ success: true, flowId: id });
}));

// YAML import/export
app.post('/import', createHandler(async (c) => {
  const body = await c.req.json<{ yaml: string; id?: string }>();
  if (!body.yaml || typeof body.yaml !== 'string') {
    throw ApiError.badRequest('Request body must include a "yaml" field');
  }

  const flow = parseYamlFlow(body.yaml, body.id);
  flowStore.saveFlow(flow);

  return c.json({ flow }, 201);
}));

app.get('/:id/export', createHandler((c) => {
  const id = c.req.param('id')!;
  const flow = flowStore.getFlow(id);
  if (!flow) throw ApiError.notFound('Flow', id);

  try {
    const yamlContent = exportFlowToYaml(flow);
    return c.json({ yaml: yamlContent });
  } catch (err) {
    throw ApiError.internal('Failed to export flow to YAML');
  }
}));

// Validate
app.post('/validate', createHandler(async (c) => {
  const body = await validateBody(c, FlowCreateSchema);
  const now = new Date().toISOString();
  const flow: Flow = {
    ...body,
    description: body.description || '',
    created_at: now,
    updated_at: now,
  };

  const warnings = validateFlow(flow);
  const dag = buildDAG(flow);

  return c.json({
    valid: true,
    steps: flow.steps.length,
    layers: dag.layers.length,
    orderedSteps: dag.orderedSteps,
    warnings,
  });
}));

// Execute
app.post('/:id/execute', createHandler(async (c) => {
  const id = c.req.param('id')!;
  const flow = flowStore.getFlow(id);
  if (!flow) throw ApiError.notFound('Flow', id);
  if (!flow.enabled) throw ApiError.badRequest(`Flow '${id}' is disabled`);

  const execution = await executeFlow(flow, 'manual');
  return c.json(execution, 201);
}));

// YAML export helper
function exportFlowToYaml(flow: Flow): string {
  const lines: string[] = [];
  lines.push(`id: ${flow.id}`);
  lines.push(`label: "${flow.label}"`);
  if (flow.description) lines.push(`description: "${flow.description}"`);
  lines.push(`max_runtime: ${flow.max_runtime}`);
  lines.push(`max_concurrent: ${flow.max_concurrent}`);
  lines.push(`enabled: ${flow.enabled}`);
  if (flow.schedule) lines.push(`schedule: "${flow.schedule}"`);
  if (flow.trigger_on) lines.push(`trigger_on: "${flow.trigger_on}"`);
  if (flow.tags.length > 0) lines.push(`tags: [${flow.tags.join(', ')}]`);
  lines.push('');
  lines.push('steps:');
  for (const step of flow.steps) {
    lines.push(`  - id: ${step.id}`);
    lines.push(`    agent: ${step.agent}`);
    lines.push(`    action: ${step.action}`);
    if (step.tool) lines.push(`    tool: "${step.tool}"`);
    if (step.prompt) lines.push(`    prompt: "${step.prompt}"`);
    if (step.channel) lines.push(`    channel: "${step.channel}"`);
    if (step.depends_on.length > 0) {
      lines.push(`    depends_on: [${step.depends_on.join(', ')}]`);
    }
    if (step.timeout !== 30000) lines.push(`    timeout: ${step.timeout}`);
    if (step.retry !== 3) lines.push(`    retry: ${step.retry}`);
    if (step.retry_backoff !== 1000) lines.push(`    retry_backoff: ${step.retry_backoff}`);
    if (step.fallback_step) lines.push(`    fallback_step: ${step.fallback_step}`);
    if (step.on_failed !== 'notify') lines.push(`    on_failed: ${step.on_failed}`);
    if (step.output_filter && step.output_filter.length > 0) {
      lines.push(`    output_filter: [${step.output_filter.join(', ')}]`);
    }
  }
  return lines.join('\n');
}

export default app;
