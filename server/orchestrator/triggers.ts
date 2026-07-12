import type { TriggerDefinition, Flow, FlowExecution } from './types';
import { executeFlow, resumeFromCheckpoint } from './engine';
import type { CheckpointStoreInterface } from './engine';
import { logger } from '../observability/logger';
import { ApiError } from '../lib/ApiError';

const TAG = 'ORCH_TRIGGER';

const triggers = new Map<string, TriggerDefinition>();
const cronIntervals = new Map<string, ReturnType<typeof setInterval>>();
let eventHandlers: Array<{ pattern: string; callback: (payload: Record<string, unknown>) => Promise<void> }> = [];

export function registerTrigger(def: TriggerDefinition, flow?: Flow): void {
  if (triggers.has(def.flowId)) {
    throw ApiError.conflict(`Trigger already registered for flow '${def.flowId}'`);
  }

  triggers.set(def.flowId, def);

  switch (def.type) {
    case 'cron':
      setupCronTimer(def, flow);
      break;
    case 'event':
      setupEventHandler(def, flow);
      break;
    case 'flow_completion':
      // Wait for another flow to complete
      subscribeFlowCompletion(def);
      break;
    case 'manual':
      // No auto-setup needed — triggered via API
      logger.info(TAG, `Manual trigger registered for '${def.flowId}'`);
      break;
  }
}

function setupCronTimer(def: TriggerDefinition, flow?: Flow): void {
  if (!flow) {
    logger.warn(TAG, `Cron trigger for '${def.flowId}' has no flow reference — will not schedule`);
    return;
  }

  const intervalMs = parseCronInterval(def.pattern);
  if (intervalMs <= 0) {
    logger.error(TAG, `Invalid cron pattern '${def.pattern}' for flow '${def.flowId}'`);
    return;
  }

  const interval = setInterval(async () => {
    if (!def.enabled) return;
    try {
      logger.info(TAG, `Cron trigger firing for '${def.flowId}'`);
      await executeFlow(flow, `cron:${def.pattern}`);
      def.lastFired = new Date().toISOString();
    } catch (err) {
      logger.error(TAG, `Cron trigger execution failed for '${def.flowId}'`, { error: String(err) });
    }
  }, intervalMs);

  cronIntervals.set(def.flowId, interval);
  logger.info(TAG, `Cron trigger registered for '${def.flowId}' — interval: ${intervalMs}ms`);
}

function setupEventHandler(def: TriggerDefinition, flow?: Flow): void {
  if (!flow) {
    logger.warn(TAG, `Event trigger for '${def.flowId}' has no flow reference`);
    return;
  }

  const handler = async (payload: Record<string, unknown>): Promise<void> => {
    if (!def.enabled) return;
    try {
      await executeFlow(flow, `event:${def.pattern}`);
      def.lastFired = new Date().toISOString();
    } catch (err) {
      logger.error(TAG, `Event trigger execution failed for '${def.flowId}'`, { error: String(err) });
    }
  };

  eventHandlers.push({ pattern: def.pattern, callback: handler });
  logger.info(TAG, `Event trigger registered for '${def.flowId}' — pattern: ${def.pattern}`);
}

function subscribeFlowCompletion(def: TriggerDefinition): void {
  if (!def.pattern) {
    logger.error(TAG, `flow_completion trigger for '${def.flowId}' has no source flow pattern`);
    return;
  }

  const handler = async (payload: Record<string, unknown>): Promise<void> => {
    if (!def.enabled) return;
    try {
      // Bootstrapped: look up the flow and execute
      logger.info(TAG, `Flow completion trigger fired for '${def.flowId}' from '${def.pattern}'`);
    } catch (err) {
      logger.error(TAG, `Flow completion trigger failed for '${def.flowId}'`, { error: String(err) });
    }
  };

  eventHandlers.push({ pattern: `flow.completed`, callback: handler });
}

function parseCronInterval(pattern: string): number {
  // Simplified cron parser supporting common patterns:
  // 'every_N_minutes', 'every_N_hours', 'hourly', 'daily', 'weekly'
  if (pattern === 'hourly') return 3600000;
  if (pattern === 'daily') return 86400000;
  if (pattern === 'weekly') return 604800000;

  const hourlyMatch = pattern.match(/^every_(\d+)_minutes$/);
  if (hourlyMatch) {
    const mins = parseInt(hourlyMatch[1], 10);
    if (mins >= 1 && mins <= 1440) return mins * 60000;
  }

  const dailyMatch = pattern.match(/^every_(\d+)_hours$/);
  if (dailyMatch) {
    const hrs = parseInt(dailyMatch[1], 10);
    if (hrs >= 1 && hrs <= 24) return hrs * 3600000;
  }

  return 0;
}

export function unregisterTrigger(flowId: string): boolean {
  const def = triggers.get(flowId);
  if (!def) return false;

  const interval = cronIntervals.get(flowId);
  if (interval) {
    clearInterval(interval);
    cronIntervals.delete(flowId);
  }

  eventHandlers = eventHandlers.filter(h => {
    if (def.type === 'event' && h.pattern === def.pattern) return false;
    if (def.type === 'flow_completion' && h.pattern === 'flow.completed') return false;
    return true;
  });

  triggers.delete(flowId);
  logger.info(TAG, `Trigger unregistered for '${flowId}'`);
  return true;
}

export function getTrigger(flowId: string): TriggerDefinition | undefined {
  return triggers.get(flowId);
}

export function listTriggers(): TriggerDefinition[] {
  return Array.from(triggers.values());
}

export function getTriggerHealth(): Record<string, unknown> {
  return {
    total: triggers.size,
    cron: Array.from(triggers.values()).filter(t => t.type === 'cron').length,
    event: Array.from(triggers.values()).filter(t => t.type === 'event').length,
    manual: Array.from(triggers.values()).filter(t => t.type === 'manual').length,
    flowCompletion: Array.from(triggers.values()).filter(t => t.type === 'flow_completion').length,
    activeTimers: cronIntervals.size,
    eventHandlers: eventHandlers.length,
  };
}

export function resetTriggers(): void {
  for (const [, interval] of cronIntervals) {
    clearInterval(interval);
  }
  cronIntervals.clear();
  triggers.clear();
  eventHandlers = [];
}

export function triggerManual(flow: Flow): Promise<FlowExecution> {
  return executeFlow(flow, 'manual');
}
