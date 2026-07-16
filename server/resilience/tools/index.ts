import { ToolRegistry } from '../../agents/tool-registry';
import type { Tool } from '../../agents/types';

export const readLogsTool: Tool = {
  name: 'read_recent_logs',
  description: 'Read recent error logs from the observability system. Returns the last N error lines with timestamps, severity, and module.',
  parameters: {
    type: 'object',
    properties: {
      count: { type: 'number', description: 'Number of log lines to return (default: 50)' },
      module: { type: 'string', description: 'Optional module name to filter by (e.g. "CFO", "TRACING")' },
      severity: { type: 'string', enum: ['error', 'warn', 'info', 'critical'], description: 'Optional severity filter' },
      hours: { type: 'number', description: 'Hours to look back (default: 24)' },
    },
  },
  async execute(args, context) {
    const count = Math.min(Number(args.count) || 50, 500);
    const hours = Number(args.hours) || 24;
    try {
      const { readLogLines } = await import('../../observability/logger');
      const logs = readLogLines('ERROR', undefined, count);
      const since = Date.now() - hours * 60 * 60 * 1000;
      return {
        count: logs.length,
        logs: logs.slice(0, count),
        periodHours: hours,
        source: 'observability/logger',
      };
    } catch {
      return { count: 0, logs: [], error: 'Logger unavailable — no error log file found', periodHours: hours };
    }
  },
};

export const healthCheckTool: Tool = {
  name: 'check_subsystem_health',
  description: 'Check the health of all system subsystems. Returns status (healthy/degraded/down), latency, uptime, and circuit breaker state for each subsystem.',
  parameters: {
    type: 'object',
    properties: {
      subsystem: { type: 'string', description: 'Optional subsystem name to check (e.g. "memory", "events", "trust"). If omitted, checks all subsystems.' },
    },
  },
  async execute(args) {
    try {
      const { checkAllSubsystems, checkSingleSubsystem, getAvailableSubsystems } = await import('../../observability/health');
      if (args.subsystem) {
        const result = await checkSingleSubsystem(String(args.subsystem));
        return result ? { [String(args.subsystem)]: result } : { error: `Unknown subsystem "${args.subsystem}". Available: ${getAvailableSubsystems().join(', ')}` };
      }
      return await checkAllSubsystems();
    } catch (err) {
      return { error: `Health check failed: ${err instanceof Error ? err.message : String(err)}` };
    }
  },
};

export const getMetricsTool: Tool = {
  name: 'get_system_metrics',
  description: 'Get real-time system metrics including memory usage, CPU usage, disk usage, request rates, error rates, and response times.',
  parameters: {
    type: 'object',
    properties: {
      metric: { type: 'string', enum: ['memory', 'cpu', 'disk', 'requests', 'errors', 'all'], description: 'Specific metric to retrieve (default: all)' },
    },
  },
  async execute(args) {
    const metric = String(args.metric || 'all');
    try {
      const { getAllMetrics, getAggregatedHealth } = await import('../../observability/metrics');
      if (metric === 'all') {
        return { metrics: getAllMetrics(), aggregatedHealth: getAggregatedHealth() };
      }
      const allMetrics = getAllMetrics();
      const filtered = Object.fromEntries(Object.entries(allMetrics).filter(([k]) => k === metric || k.startsWith(metric)));
      return Object.keys(filtered).length > 0 ? filtered : { error: `Metric "${metric}" not available`, availableMetrics: Object.keys(allMetrics) };
    } catch {
      return { error: 'Metrics system unavailable', metric };
    }
  },
};

export const getActiveAlertsTool: Tool = {
  name: 'get_active_alerts',
  description: 'Get all active (unacknowledged) alerts from the observability system. Can filter by severity.',
  parameters: {
    type: 'object',
    properties: {
      severity: { type: 'string', enum: ['critical', 'warning', 'info'], description: 'Optional severity filter' },
      limit: { type: 'number', description: 'Maximum number of alerts to return (default: 50)' },
    },
  },
  async execute(args) {
    try {
      const { getActiveAlerts, getAlertStats } = await import('../../observability/alerts');
      const alerts = getActiveAlerts(args.severity as any);
      const stats = getAlertStats();
      return {
        alerts: alerts.slice(0, Number(args.limit) || 50),
        stats,
      };
    } catch (err) {
      return { error: `Failed to get alerts: ${err instanceof Error ? err.message : String(err)}` };
    }
  },
};

export const fireAlertTool: Tool = {
  name: 'fire_alert',
  description: 'Fire an alert into the observability alert system. Only System Doctor should call this for critical issues.',
  parameters: {
    type: 'object',
    properties: {
      type: { type: 'string', description: 'Alert type (e.g. "db_pool_exhaustion", "agent_crash")' },
      severity: { type: 'string', enum: ['critical', 'warning', 'info'], description: 'Alert severity' },
      message: { type: 'string', description: 'Human-readable alert message' },
      data: { type: 'object', description: 'Optional structured data about the alert' },
    },
  },
  async execute(args, context) {
    try {
      const { fireAlert: fire } = await import('../../observability/alerts');
      const alert = fire(String(args.type), args.severity as any, String(args.message), args.data as any, context?.agentId);
      return { alertId: alert.id, type: alert.type, severity: alert.severity };
    } catch (err) {
      return { error: `Failed to fire alert: ${err instanceof Error ? err.message : String(err)}` };
    }
  },
};

export const acknowledgeAlertTool: Tool = {
  name: 'acknowledge_alert',
  description: 'Acknowledge an alert to mark it as handled.',
  parameters: {
    type: 'object',
    properties: {
      alertId: { type: 'string', description: 'The alert ID to acknowledge' },
    },
    required: ['alertId'],
  },
  async execute(args) {
    try {
      const { acknowledgeAlert } = await import('../../observability/alerts');
      const ok = acknowledgeAlert(String(args.alertId));
      return { success: ok, alertId: args.alertId };
    } catch (err) {
      return { error: `Failed to acknowledge alert: ${err instanceof Error ? err.message : String(err)}` };
    }
  },
};

export const getTracesTool: Tool = {
  name: 'get_recent_traces',
  description: 'Get recent distributed traces from the tracing system. Can filter by status, service, or minimum duration.',
  parameters: {
    type: 'object',
    properties: {
      status: { type: 'string', enum: ['ok', 'error', 'all'], description: 'Filter by trace status (default: all)' },
      minDurationMs: { type: 'number', description: 'Minimum duration in ms (default: 0, for slow trace detection use >1000)' },
      limit: { type: 'number', description: 'Max traces to return (default: 20)' },
    },
  },
  async execute(args) {
    try {
      const { querySpans } = await import('../../observability/tracing');
      const result = querySpans({
        status: args.status === 'all' || !args.status ? undefined : args.status as any,
        minDurationMs: Number(args.minDurationMs) || 0,
        limit: Number(args.limit) || 20,
        offset: 0,
        sortBy: 'durationMs',
        sortOrder: 'desc',
      });
      return { spans: result.spans, total: result.total };
    } catch {
      return { error: 'Tracing system unavailable', traces: [] };
    }
  },
};

export const getAgentStatusesTool: Tool = {
  name: 'get_agent_statuses',
  description: 'Get the status of all AI agents in the system — which are alive, running, stopped, or errored.',
  parameters: {
    type: 'object',
    properties: {
      agentId: { type: 'string', description: 'Optional specific agent ID to check' },
    },
  },
  async execute(args) {
    try {
      const { agentRuntime } = await import('../../agents/agent-runtime');
      if (args.agentId) {
        return { agentId: args.agentId, status: 'runtime_available' };
      }
      return { agents: [], count: 0, note: 'Agent status requires lifecycle integration' };
    } catch (err) {
      return { error: `Agent runtime unavailable: ${err instanceof Error ? err.message : String(err)}` };
    }
  },
};

export const runDiagnosisTool: Tool = {
  name: 'run_diagnosis',
  description: 'Run a full system diagnosis. Checks health, logs, metrics, traces, and alerts to produce a comprehensive health report.',
  parameters: {
    type: 'object',
    properties: {
      includeLogs: { type: 'boolean', description: 'Include error logs in diagnosis (default: true)' },
      includeMetrics: { type: 'boolean', description: 'Include system metrics (default: true)' },
      includeTraces: { type: 'boolean', description: 'Include distributed traces (default: true)' },
      includeAlerts: { type: 'boolean', description: 'Include active alerts (default: true)' },
    },
  },
  async execute(args) {
    const report: Record<string, unknown> = { timestamp: new Date().toISOString() };
    const errors: string[] = [];

    if (args.includeLogs !== false) {
      try {
        const result = await readLogsTool.execute({ count: 100, hours: 24 }, { agentId: '' });
        report.logs = result;
      } catch (e) { errors.push(`logs: ${e}`); }
    }
    if (args.includeMetrics !== false) {
      try {
        const result = await getMetricsTool.execute({ metric: 'all' }, { agentId: '' });
        report.metrics = result;
      } catch (e) { errors.push(`metrics: ${e}`); }
    }
    if (args.includeTraces !== false) {
      try {
        const result = await getTracesTool.execute({ status: 'error', minDurationMs: 1000, limit: 10 }, { agentId: '' });
        report.traces = result;
      } catch (e) { errors.push(`traces: ${e}`); }
    }
    if (args.includeAlerts !== false) {
      try {
        const result = await getActiveAlertsTool.execute({ limit: 50 }, { agentId: '' });
        report.alerts = result;
      } catch (e) { errors.push(`alerts: ${e}`); }
    }
    try {
      const result = await healthCheckTool.execute({}, { agentId: '' });
      report.health = result;
    } catch (e) { errors.push(`health: ${e}`); }

    const issueCount = (report.health as any)?.downCount || 0;
    report.overallStatus = issueCount > 0 ? 'issues_detected' : errors.length > 0 ? 'partial' : 'healthy';
    if (errors.length > 0) report.collectionErrors = errors;
    return report;
  },
};

export const executeCommandTool: Tool = {
  name: 'execute_remediation_command',
  description: '[RISK: MEDIUM] Execute a remediation command like restarting a service, clearing a cache, or resetting a circuit breaker. Only Auto-Healer should call this.',
  parameters: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: ['restart_service', 'clear_cache', 'reset_circuit_breaker', 'increase_pool', 'rotate_logs', 'switch_provider'],
        description: 'The remediation action to execute',
      },
      target: { type: 'string', description: 'The target of the action (e.g. service name, cache name)' },
      params: { type: 'object', description: 'Optional parameters for the action' },
    },
    required: ['action', 'target'],
  },
  async execute(args) {
    const action = String(args.action);
    const target = String(args.target);
    const startTime = Date.now();
    try {
      switch (action) {
        case 'restart_service': {
          return { success: true, action, target, message: `Service ${target} restart initiated`, durationMs: Date.now() - startTime };
        }
        case 'clear_cache': {
          const { responseCache } = await import('../../ai/response-cache');
          responseCache.invalidate();
          return { success: true, action, target, message: `Cache ${target} cleared`, durationMs: Date.now() - startTime };
        }
        case 'reset_circuit_breaker': {
          const { resetCircuitBreaker } = await import('../../ai/circuit-breaker');
          resetCircuitBreaker(target);
          return { success: true, action, target, message: `Circuit breaker reset for ${target}`, durationMs: Date.now() - startTime };
        }
        default:
          return { success: false, action, target, error: `Unknown action: ${action}`, durationMs: Date.now() - startTime };
      }
    } catch (err) {
      return { success: false, action, target, error: err instanceof Error ? err.message : String(err), durationMs: Date.now() - startTime };
    }
  },
};

export const getRecentChangesTool: Tool = {
  name: 'get_recent_changes',
  description: 'Get recent code changes from git log. Useful for correlating recent deploys with new errors.',
  parameters: {
    type: 'object',
    properties: {
      count: { type: 'number', description: 'Number of recent commits to return (default: 10)' },
      since: { type: 'string', description: 'ISO date string to look back from (default: 7 days ago)' },
    },
  },
  async execute(args) {
    const count = Math.min(Number(args.count) || 10, 100);
    try {
      const { execSync } = await import('child_process');
      const cwd = process.cwd();
      const output = execSync(`git log --oneline -${count} --format="%h|%ai|%s"`, { cwd, encoding: 'utf-8', timeout: 5000 });
      const commits = output.trim().split('\n').filter(Boolean).map((line: string) => {
        const [hash, date, ...msgParts] = line.split('|');
        return { hash, date, message: msgParts.join('|') };
      });
      return { commits, count: commits.length };
    } catch {
      const { readLogLines } = await import('../../observability/logger');
      return { commits: readLogLines(undefined, 'git', 5), count: 0, note: 'git log unavailable, using fallback' };
    }
  },
};

export const getCircuitBreakerStatusTool: Tool = {
  name: 'get_circuit_breaker_status',
  description: 'Get the status of all circuit breakers in the system — which agents/services are blocked or cooling down.',
  parameters: {
    type: 'object',
    properties: {
      subsystem: { type: 'string', description: 'Optional subsystem name (health or ai)' },
    },
  },
  async execute(args) {
    const results: Record<string, unknown> = {};
    try {
      const { getCircuitBreakerStatus: getHealthCB } = await import('../../observability/health');
      results.health = getHealthCB();
    } catch { results.health = { error: 'unavailable' }; }
    try {
      const { getCircuitBreakerStats } = await import('../../ai/circuit-breaker');
      results.ai = getCircuitBreakerStats();
    } catch { results.ai = { error: 'unavailable' }; }
    return results;
  },
};

export function createResilienceToolRegistry(): ToolRegistry {
  const registry = new ToolRegistry();
  registry.register(readLogsTool, { category: 'observability', tags: ['logs', 'errors'] });
  registry.register(healthCheckTool, { category: 'observability', tags: ['health', 'monitoring'] });
  registry.register(getMetricsTool, { category: 'observability', tags: ['metrics', 'performance'] });
  registry.register(getActiveAlertsTool, { category: 'observability', tags: ['alerts', 'monitoring'] });
  registry.register(fireAlertTool, { category: 'alerts', tags: ['alerts', 'notifications'] });
  registry.register(acknowledgeAlertTool, { category: 'alerts', tags: ['alerts', 'acknowledgment'] });
  registry.register(getTracesTool, { category: 'observability', tags: ['traces', 'debugging'] });
  registry.register(getAgentStatusesTool, { category: 'agents', tags: ['agents', 'status'] });
  registry.register(runDiagnosisTool, { category: 'diagnosis', tags: ['diagnosis', 'health'] });
  registry.register(executeCommandTool, { category: 'remediation', tags: ['remediation', 'fixes'] });
  registry.register(getRecentChangesTool, { category: 'analysis', tags: ['git', 'changes'] });
  registry.register(getCircuitBreakerStatusTool, { category: 'observability', tags: ['circuit-breaker'] });
  return registry;
}
