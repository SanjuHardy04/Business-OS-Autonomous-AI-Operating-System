import { Counter, Gauge, Histogram, Registry } from 'prom-client';

const registry = new Registry();

interface AgentMetricLabels {
  agentId: string;
  agentName: string;
  department: string;
}

const agentRunCounter = new Counter({
  name: 'agent_runs_total',
  help: 'Total number of agent runs',
  labelNames: ['agent_id', 'agent_name', 'department'],
  registers: [registry],
});

const agentErrorCounter = new Counter({
  name: 'agent_errors_total',
  help: 'Total number of agent errors',
  labelNames: ['agent_id', 'agent_name', 'department', 'error_type'],
  registers: [registry],
});

const agentRunDuration = new Histogram({
  name: 'agent_run_duration_ms',
  help: 'Agent run duration in milliseconds',
  labelNames: ['agent_id', 'agent_name', 'department'],
  buckets: [50, 100, 200, 500, 1000, 2000, 5000, 10000, 30000, 60000],
  registers: [registry],
});

const agentTokenUsage = new Counter({
  name: 'agent_token_usage_total',
  help: 'Total token usage by agent',
  labelNames: ['agent_id', 'agent_name', 'department', 'token_type'],
  registers: [registry],
});

const agentCostTotal = new Counter({
  name: 'agent_cost_total',
  help: 'Total cost accrued by agent in cents',
  labelNames: ['agent_id', 'agent_name', 'department'],
  registers: [registry],
});

const agentLlmLatency = new Histogram({
  name: 'agent_llm_latency_ms',
  help: 'LLM call latency in milliseconds',
  labelNames: ['agent_id', 'model', 'provider'],
  buckets: [100, 200, 500, 1000, 2000, 5000, 10000, 30000, 60000, 120000],
  registers: [registry],
});

const agentActiveGauge = new Gauge({
  name: 'agent_active_runs',
  help: 'Number of currently active agent runs',
  labelNames: ['agent_id', 'department'],
  registers: [registry],
});

const agentToolCallCounter = new Counter({
  name: 'agent_tool_calls_total',
  help: 'Total number of tool calls by agent',
  labelNames: ['agent_id', 'agent_name', 'department', 'tool_name'],
  registers: [registry],
});

const agentMemoryOpCounter = new Counter({
  name: 'agent_memory_operations_total',
  help: 'Total memory operations by agent',
  labelNames: ['agent_id', 'agent_name', 'operation_type'],
  registers: [registry],
});

let activeRunCounts = new Map<string, number>();

export function trackAgentRun(agentId: string, labels: AgentMetricLabels): void {
  agentRunCounter.inc({ agent_id: agentId, agent_name: labels.agentName, department: labels.department });

  const current = activeRunCounts.get(agentId) || 0;
  activeRunCounts.set(agentId, current + 1);
  agentActiveGauge.set({ agent_id: agentId, department: labels.department }, current + 1);
}

export function trackAgentError(agentId: string, labels: AgentMetricLabels, errorType: string): void {
  agentErrorCounter.inc({
    agent_id: agentId,
    agent_name: labels.agentName,
    department: labels.department,
    error_type: errorType,
  });
}

export function trackAgentRunDuration(agentId: string, labels: AgentMetricLabels, durationMs: number): void {
  agentRunDuration.observe({ agent_id: agentId, agent_name: labels.agentName, department: labels.department }, durationMs);
}

export function trackAgentRunEnd(agentId: string, labels: AgentMetricLabels): void {
  const current = activeRunCounts.get(agentId) || 1;
  const next = Math.max(0, current - 1);
  activeRunCounts.set(agentId, next);
  agentActiveGauge.set({ agent_id: agentId, department: labels.department }, next);
}

export function trackTokenUsage(agentId: string, labels: AgentMetricLabels, inputTokens: number, outputTokens: number): void {
  agentTokenUsage.inc({ agent_id: agentId, agent_name: labels.agentName, department: labels.department, token_type: 'input' }, inputTokens);
  agentTokenUsage.inc({ agent_id: agentId, agent_name: labels.agentName, department: labels.department, token_type: 'output' }, outputTokens);
}

export function trackAgentCost(agentId: string, labels: AgentMetricLabels, costCents: number): void {
  agentCostTotal.inc({ agent_id: agentId, agent_name: labels.agentName, department: labels.department }, costCents);
}

export function trackLlmLatency(agentId: string, model: string, provider: string, latencyMs: number): void {
  agentLlmLatency.observe({ agent_id: agentId, model, provider }, latencyMs);
}

export function trackToolCall(agentId: string, labels: AgentMetricLabels, toolName: string): void {
  agentToolCallCounter.inc({ agent_id: agentId, agent_name: labels.agentName, department: labels.department, tool_name: toolName });
}

export function trackMemoryOp(agentId: string, agentName: string, operationType: string): void {
  agentMemoryOpCounter.inc({ agent_id: agentId, agent_name: agentName, operation_type: operationType });
}

export function getAgentMetricsRegistry(): Registry {
  return registry;
}

export function getAgentMetricsContentType(): string {
  return registry.contentType;
}

export async function getAgentMetrics(): Promise<string> {
  return registry.metrics();
}

export function resetAgentMetrics(): void {
  registry.resetMetrics();
  activeRunCounts.clear();
}

export type { AgentMetricLabels };