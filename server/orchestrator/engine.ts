import type { Flow, FlowExecution, FlowStatus, StepExecution, StepStatus, FlowCheckpoint } from './types';
import { DEFAULT_STEP_TIMEOUT, RETRY_MAX, RETRY_BACKOFF_BASE, MAX_PIPELINE_RUNTIME, MAX_CONCURRENT_FLOWS } from './types';
import { buildDAG } from './parser';
import { logger } from '../observability/logger';
import { publish } from '../events/bus';

const TAG = 'ORCH_ENGINE';

const activeExecutions = new Map<string, FlowExecution>();
const executionLocks = new Set<string>();
let activeCount = 0;
const queue: Array<{ flow: Flow; trigger: string; checkpoint?: FlowCheckpoint }> = [];
let checkpointStore: CheckpointStoreInterface | null = null;
let historyStore: HistoryStoreInterface | null = null;

export interface CheckpointStoreInterface {
  saveCheckpoint(checkpoint: FlowCheckpoint): boolean;
  loadCheckpoint(runId: string): FlowCheckpoint | undefined;
  deleteCheckpoint(runId: string): boolean;
}

export interface HistoryStoreInterface {
  append(execution: FlowExecution): boolean;
  update(execution: FlowExecution): boolean;
}

export function setStores(cs: CheckpointStoreInterface, hs: HistoryStoreInterface): void {
  checkpointStore = cs;
  historyStore = hs;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function generateRunId(flowId: string): string {
  return `${flowId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

async function fireEvent(type: string, payload: Record<string, unknown>): Promise<void> {
  try {
    await publish({ type, source: 'orchestrator', payload, depth: 0 });
  } catch {
    // Event system may not be available — pipeline continues without event
  }
}

function now(): string {
  return new Date().toISOString();
}

function makeStepExecution(): StepExecution {
  return {
    stepId: '',
    status: 'pending',
    startedAt: null,
    completedAt: null,
    duration: 0,
    retries: 0,
    error: null,
    output: null,
  };
}

function sleepMs(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}

export async function executeFlow(
  flow: Flow,
  trigger: string,
  checkpoint?: FlowCheckpoint,
): Promise<FlowExecution> {
  if (activeCount >= MAX_CONCURRENT_FLOWS) {
    queue.push({ flow, trigger, checkpoint });
    logger.info(TAG, `Flow ${flow.id} queued (${activeCount}/${MAX_CONCURRENT_FLOWS} active)`);
    throw new Error(`Too many concurrent flows (${MAX_CONCURRENT_FLOWS} max). Flow queued.`);
  }

  if (executionLocks.has(flow.id)) {
    if (flow.max_concurrent <= 1) {
      throw new Error(`Flow '${flow.id}' is already running (max_concurrent=1)`);
    }
  }

  executionLocks.add(flow.id);
  activeCount++;

  const runId = checkpoint?.runId || generateRunId(flow.id);
  const dag = buildDAG(flow);

  const execution: FlowExecution = {
    flowId: flow.id,
    runId,
    trigger,
    startedAt: checkpoint?.startedAt || now(),
    completedAt: null,
    status: 'running',
    steps: {},
    totalDuration: 0,
    error: null,
    checkpoint: runId,
  };

  for (const step of flow.steps) {
    execution.steps[step.id] = {
      ...makeStepExecution(),
      stepId: step.id,
      status: checkpoint?.steps?.[step.id]?.status === 'completed' ? 'completed' : 'pending',
    };
  }

  activeExecutions.set(runId, execution);
  await fireEvent('flow.started', { flowId: flow.id, runId, trigger });
  if (historyStore) historyStore.append({ ...execution });

  const stepMap = new Map(flow.steps.map(s => [s.id, s]));
  const startTime = Date.now();
  let finalStatus: FlowStatus = 'completed';

  try {
    for (const layer of dag.layers) {
      const promises: Promise<void>[] = [];

      for (const stepId of layer) {
        const stepExec = execution.steps[stepId];
        if (stepExec.status === 'completed') continue;

        const stepDef = stepMap.get(stepId)!;
        promises.push(executeStep(flow, stepDef, execution, stepMap, startTime));
      }

      if (promises.length > 0) {
        await Promise.allSettled(promises);
      }

      // Check runtime
      if (Date.now() - startTime > flow.max_runtime) {
        finalStatus = 'timed_out';
        execution.error = `Pipeline exceeded max runtime of ${flow.max_runtime}ms`;
        logger.error(TAG, `Flow ${flow.id} timed out`, { runId, runtime: Date.now() - startTime });
        break;
      }

      // Check if all steps in this layer failed
      for (const stepId of layer) {
        const stepEx = execution.steps[stepId];
        if (stepEx.status === 'failed' || stepEx.status === 'timed_out') {
          cascadeFailure(flow, stepId, execution, stepMap);
          finalStatus = 'failed';
        }
      }
    }

    // Check final status — honor interrupted statuses
    if (execution.status === 'paused') {
      finalStatus = 'paused';
    } else if (finalStatus === 'timed_out') {
      // Already set in the timeout check above — preserve it
    } else {
      const allCompleted = flow.steps.every(s => execution.steps[s.id].status === 'completed');
      const anyFailed = flow.steps.some(s =>
        execution.steps[s.id].status === 'failed' || execution.steps[s.id].status === 'timed_out'
      );

      if (allCompleted) {
        finalStatus = 'completed';
      } else if (anyFailed) {
        finalStatus = 'failed';
      } else {
        const allSkippedOrCompleted = flow.steps.every(s =>
          execution.steps[s.id].status === 'completed' || execution.steps[s.id].status === 'skipped'
        );
        if (allSkippedOrCompleted) finalStatus = 'completed';
      }
    }
  } catch (err: unknown) {
    finalStatus = 'failed';
    execution.error = err instanceof Error ? err.message : String(err);
    logger.error(TAG, `Flow ${flow.id} execution error`, { runId, error: execution.error });

    for (const step of flow.steps) {
      if (execution.steps[step.id].status === 'pending') {
        execution.steps[step.id].status = 'skipped';
      }
    }
  } finally {
    execution.status = finalStatus;
    execution.completedAt = now();
    execution.totalDuration = Date.now() - startTime;

    if (checkpointStore) {
      checkpointStore.deleteCheckpoint(runId);
    }
    if (historyStore) {
      historyStore.update({ ...execution });
    }

    activeExecutions.delete(runId);
    executionLocks.delete(flow.id);
    activeCount--;

    const eventType = finalStatus === 'completed' ? 'flow.completed' : 'flow.failed';
    await fireEvent(eventType, {
      flowId: flow.id, runId, status: finalStatus,
      totalDuration: execution.totalDuration,
      error: execution.error,
    });

    processQueue();
  }

  return execution;
}

async function executeStep(
  flow: Flow,
  stepDef: Flow['steps'][0],
  execution: FlowExecution,
  stepMap: Map<string, Flow['steps'][0]>,
  startTime: number,
): Promise<void> {
  const stepExec = execution.steps[stepDef.id];
  stepExec.status = 'running';
  stepExec.startedAt = now();

  const timeout = stepDef.timeout || DEFAULT_STEP_TIMEOUT;
  const maxRetries = stepDef.retry || RETRY_MAX;
  const backoffBase = stepDef.retry_backoff || RETRY_BACKOFF_BASE;

  // Save checkpoint
  if (checkpointStore) {
    if (execution.steps[stepDef.id].status === 'running') {
      const cp: FlowCheckpoint = {
        flowId: flow.id,
        runId: execution.runId,
        completedStepIds: Object.entries(execution.steps)
          .filter(([, s]) => s.status === 'completed' || s.status === 'skipped')
          .map(([id]) => id),
        currentStepId: stepDef.id,
        steps: { ...execution.steps },
        startedAt: execution.startedAt,
        trigger: execution.trigger,
      };
      checkpointStore.saveCheckpoint(cp);
    }
  }

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const attemptStart = Date.now();
    try {
      if (Date.now() - startTime > flow.max_runtime) {
        stepExec.status = 'timed_out';
        stepExec.error = 'Pipeline max runtime exceeded';
        stepExec.completedAt = now();
        stepExec.duration = Date.now() - attemptStart;
        return;
      }

      // Simulate step execution based on action type
      await executeAction(stepDef, timeout);

      stepExec.status = 'completed';
      stepExec.completedAt = now();
      stepExec.duration = Date.now() - attemptStart;
      stepExec.retries = attempt;
      stepExec.output = { status: 'ok', stepId: stepDef.id };

      logger.info(TAG, `Step ${stepDef.id} completed`, {
        runId: execution.runId, stepId: stepDef.id, duration: stepExec.duration, retries: attempt,
      });
      return;
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      stepExec.retries = attempt + 1;

      if (attempt >= maxRetries) {
        stepExec.status = 'failed';
        stepExec.error = errMsg;
        stepExec.completedAt = now();
        stepExec.duration = Date.now() - attemptStart;

        logger.error(TAG, `Step ${stepDef.id} failed after ${maxRetries} retries`, {
          runId: execution.runId, stepId: stepDef.id, error: errMsg,
        });

        // Try fallback
        if (stepDef.fallback_step) {
          const fallbackDef = stepMap.get(stepDef.fallback_step);
          if (fallbackDef) {
            logger.info(TAG, `Step ${stepDef.id} executing fallback ${fallbackDef.id}`);
            await executeStep(flow, fallbackDef, execution, stepMap, startTime);
          }
        } else if (stepDef.on_failed === 'skip') {
          stepExec.status = 'skipped';
          stepExec.error = errMsg;
          logger.info(TAG, `Step ${stepDef.id} skipped (on_failed=skip)`);
        } else if (stepDef.on_failed === 'pause') {
          stepExec.status = 'failed';
          execution.status = 'paused';
          logger.info(TAG, `Step ${stepDef.id} paused pipeline`);
          await fireEvent('flow.paused', {
            flowId: flow.id, runId: execution.runId, failedStep: stepDef.id,
          });
        }
        return;
      }

      // Retry with backoff
      const delay = backoffBase * Math.pow(2, attempt) + Math.random() * 500;
      logger.warn(TAG, `Step ${stepDef.id} retry ${attempt + 1}/${maxRetries}`, {
        delay: Math.round(delay), error: errMsg,
      });
      await sleep(delay);
    }
  }
}

async function executeAction(
  stepDef: Flow['steps'][0],
  timeout: number,
): Promise<void> {
  switch (stepDef.action) {
    case 'call.tool':
      if (!stepDef.tool) throw new Error(`Step '${stepDef.id}': 'call.tool' action requires a 'tool' field`);
      await simulateToolCall(stepDef.tool, timeout);
      break;
    case 'chain':
      if (!stepDef.prompt) throw new Error(`Step '${stepDef.id}': 'chain' action requires a 'prompt' field`);
      await simulateChain(stepDef.prompt, timeout);
      break;
    case 'send.message':
      if (!stepDef.channel) throw new Error(`Step '${stepDef.id}': 'send.message' action requires a 'channel' field`);
      await simulateMessage(stepDef.channel, timeout);
      break;
    case 'approval.gate':
      await simulateApproval(timeout);
      break;
    case 'shell.run':
      throw new Error(`Step '${stepDef.id}': 'shell.run' action blocked by Policy Engine (#9)`);
    default:
      throw new Error(`Step '${stepDef.id}': unknown action '${stepDef.action}'`);
  }
}

async function simulateToolCall(tool: string, timeout: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Tool '${tool}' timed out after ${timeout}ms`)), timeout);
    try {
      // In production, this would call MCP client to execute the tool
      // For now, we simulate a successful tool call
      setTimeout(() => {
        clearTimeout(timer);
        resolve();
      }, 50);
    } catch {
      clearTimeout(timer);
      reject(new Error(`Tool '${tool}' execution failed`));
    }
  });
}

async function simulateChain(prompt: string, timeout: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Chain prompt timed out after ${timeout}ms`)), timeout);
    try {
      setTimeout(() => {
        clearTimeout(timer);
        resolve();
      }, 100);
    } catch {
      clearTimeout(timer);
      reject(new Error('Chain execution failed'));
    }
  });
}

async function simulateMessage(channel: string, timeout: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Message to '${channel}' timed out after ${timeout}ms`)), timeout);
    try {
      setTimeout(() => {
        clearTimeout(timer);
        resolve();
      }, 30);
    } catch {
      clearTimeout(timer);
      reject(new Error(`Message delivery to '${channel}' failed`));
    }
  });
}

async function simulateApproval(timeout: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Approval gate timed out after ${timeout}ms`)), timeout);
    try {
      setTimeout(() => {
        clearTimeout(timer);
        resolve();
      }, 50);
    } catch {
      clearTimeout(timer);
      reject(new Error('Approval gate execution failed'));
    }
  });
}

function cascadeFailure(
  flow: Flow,
  failedStepId: string,
  execution: FlowExecution,
  stepMap: Map<string, Flow['steps'][0]>,
): void {
  for (const step of flow.steps) {
    if (step.depends_on.includes(failedStepId)) {
      const stepExec = execution.steps[step.id];
      if (stepExec.status === 'pending') {
        stepExec.status = 'skipped';
        stepExec.error = `Cascade skip: dependency '${failedStepId}' failed`;
        cascadeFailure(flow, step.id, execution, stepMap);
      }
    }
  }
}

function processQueue(): void {
  if (queue.length > 0 && activeCount < MAX_CONCURRENT_FLOWS) {
    const next = queue.shift()!;
    executeFlow(next.flow, next.trigger, next.checkpoint).catch(err => {
      logger.error(TAG, `Queued flow ${next.flow.id} execution failed`, { error: String(err) });
    });
  }
}

export function getActiveExecution(runId: string): FlowExecution | undefined {
  return activeExecutions.get(runId);
}

export function getActiveExecutions(): FlowExecution[] {
  return Array.from(activeExecutions.values());
}

export function getQueueDepth(): number {
  return queue.length;
}

export function getActiveCount(): number {
  return activeCount;
}

export function cancelExecution(runId: string): boolean {
  const exec = activeExecutions.get(runId);
  if (!exec) return false;
  exec.status = 'paused';
  exec.completedAt = now();
  logger.info(TAG, `Execution ${runId} cancelled`);
  return true;
}

export async function resumeFromCheckpoint(
  flow: Flow,
  checkpoint: FlowCheckpoint,
): Promise<FlowExecution> {
  // Restore step states from checkpoint
  for (const [stepId, stepExec] of Object.entries(checkpoint.steps)) {
    if (stepExec.status === 'running') {
      stepExec.status = 'pending';
    }
  }

  return executeFlow(flow, `resume:${checkpoint.trigger}`, checkpoint);
}

export function getHealth(): Record<string, unknown> {
  return {
    status: 'ok',
    activeExecutions: activeCount,
    queued: queue.length,
    maxConcurrent: MAX_CONCURRENT_FLOWS,
    totalExecuted: activeExecutions.size,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  };
}

export function resetEngine(): void {
  activeExecutions.clear();
  executionLocks.clear();
  activeCount = 0;
  queue.length = 0;
}
