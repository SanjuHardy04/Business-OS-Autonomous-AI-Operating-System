import { logger } from '../../../observability/logger';
import type { DetectorInput } from '../../infra/anomaly-detection';

let anomalyEngineInstance: { check: (agentId: string, current: DetectorInput, history: DetectorInput[]) => Array<Record<string, unknown>> } | null = null;

async function getEngine(): Promise<typeof anomalyEngineInstance> {
  if (anomalyEngineInstance) return anomalyEngineInstance;
  try {
    const mod = await import('../../infra/anomaly-detection');
    anomalyEngineInstance = mod.anomalyEngine as typeof anomalyEngineInstance;
  } catch {}
  return anomalyEngineInstance;
}

const historyBuffer = new Map<string, DetectorInput[]>();
const MAX_HISTORY = 200;

export function createAnomalyDetectorTask(): () => Promise<void> {
  return async () => {
    const timestamp = new Date().toISOString();
    const engine = await getEngine();
    if (!engine) {
      logger.warn('ANOMALY-DETECTOR', 'AnomalyEngine not available, skipping scan');
      return;
    }

    const metrics = await collectCurrentMetrics();
    const agents = ['revenue-monitor', 'traffic-monitor', 'system-health', 'cost-monitor'];
    let totalAlerts = 0;

    for (const agentId of agents) {
      const input: DetectorInput = {
        agentId,
        cost: metrics.cost,
        latencyMs: metrics.latencyMs,
        success: metrics.success,
        toolCalls: metrics.toolCalls,
        tokensIn: Math.round(metrics.cost / 0.0001),
        tokensOut: Math.round(metrics.cost / 0.0004),
        timestamp,
      };

      let history = historyBuffer.get(agentId) ?? [];
      history.push(input);
      if (history.length > MAX_HISTORY) {
        history = history.slice(-MAX_HISTORY);
      }
      historyBuffer.set(agentId, history);

      if (history.length >= 3) {
        const events = engine.check(agentId, input, history.slice(0, -1));
        totalAlerts += events.length;
        for (const event of events) {
          logger.warn('ANOMALY-DETECTOR', String(event.message ?? 'Anomaly detected'), {
            agentId: event.agentId,
            detectorId: event.detectorId,
            severity: event.severity,
          });
        }
      }
    }

    if (totalAlerts === 0) {
      logger.info('ANOMALY-DETECTOR', 'No anomalies detected', { agents: agents.length });
    }
  };
}

interface ScanMetrics {
  revenue: number;
  traffic: number;
  errorCount: number;
  cost: number;
  latencyMs: number;
  success: boolean;
  toolCalls: number;
}

async function collectCurrentMetrics(): Promise<ScanMetrics> {
  let errorCount = 0;
  let latencyMs = 0;
  let success = true;
  let toolCalls = 0;

  try {
    const { agentQueue: q } = await import('../../queue');
    const qStats = q.stats();
    toolCalls = qStats.totalTasks;
    errorCount = qStats.totalFailed;
  } catch {}

  return { revenue: 0, traffic: 0, errorCount, cost: 0, latencyMs, success, toolCalls };
}
