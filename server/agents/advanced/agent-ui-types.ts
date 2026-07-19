import { z } from 'zod';

// ─── KPI Card ─────────────────────────────────────────────────────

export const KpiCardSchema = z.object({
  label: z.string().min(1),
  value: z.string().min(1),
  unit: z.string().optional(),
  trend: z.enum(['up', 'down', 'flat']).optional(),
  trendValue: z.string().optional(),
  color: z.string().optional(),
  sparklineData: z.array(z.number()).optional(),
});
export type KpiCard = z.infer<typeof KpiCardSchema>;

// ─── Status Badge ─────────────────────────────────────────────────

export const StatusBadgeSchema = z.object({
  label: z.string().min(1),
  status: z.enum(['ok', 'warning', 'error', 'info', 'neutral']),
});
export type StatusBadge = z.infer<typeof StatusBadgeSchema>;

// ─── Status Row (for tables) ──────────────────────────────────────

export const StatusRowSchema = z.object({
  cells: z.array(z.string()),
  status: StatusBadgeSchema.optional(),
});
export type StatusRow = z.infer<typeof StatusRowSchema>;

// ─── Table ─────────────────────────────────────────────────────────

export const AgentTableSchema = z.object({
  headers: z.array(z.string()).min(1),
  rows: z.array(StatusRowSchema).min(1),
});
export type AgentTable = z.infer<typeof AgentTableSchema>;

// ─── Bar Chart ─────────────────────────────────────────────────────

export const BarChartSchema = z.object({
  labels: z.array(z.string()).min(1),
  values: z.array(z.number()).min(1),
  color: z.string().optional(),
  height: z.number().optional(),
});
export type BarChart = z.infer<typeof BarChartSchema>;

// ─── Line Chart ────────────────────────────────────────────────────

export const LineChartSchema = z.object({
  labels: z.array(z.string()).optional(),
  values: z.array(z.number()).min(1),
  color: z.string().optional(),
  height: z.number().optional(),
  fill: z.boolean().optional(),
});
export type LineChart = z.infer<typeof LineChartSchema>;

// ─── Pie Chart ─────────────────────────────────────────────────────

export const PieChartSchema = z.object({
  labels: z.array(z.string()).min(1),
  values: z.array(z.number()).min(1),
  colors: z.array(z.string()).optional(),
  size: z.number().optional(),
});
export type PieChart = z.infer<typeof PieChartSchema>;

// ─── Agent UI Component (union) ────────────────────────────────────

export const AgentUiComponentSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('kpi-card'), data: KpiCardSchema }),
  z.object({ type: z.literal('table'), data: AgentTableSchema }),
  z.object({ type: z.literal('bar-chart'), data: BarChartSchema }),
  z.object({ type: z.literal('line-chart'), data: LineChartSchema }),
  z.object({ type: z.literal('pie-chart'), data: PieChartSchema }),
  z.object({ type: z.literal('status-list'), data: z.object({ items: z.array(StatusBadgeSchema) }) }),
  z.object({ type: z.literal('html'), data: z.object({ html: z.string() }) }),
]);
export type AgentUiComponent = z.infer<typeof AgentUiComponentSchema>;

// ─── Dashboard ─────────────────────────────────────────────────────

export const DashboardSectionSchema = z.object({
  title: z.string().min(1),
  cols: z.number().min(1).max(4).default(2),
  components: z.array(AgentUiComponentSchema).min(1),
});
export type DashboardSection = z.infer<typeof DashboardSectionSchema>;

export const AgentDashboardSchema = z.object({
  title: z.string().min(1),
  agentId: z.string().min(1),
  refreshInterval: z.number().int().positive().optional(),
  sections: z.array(DashboardSectionSchema).min(1),
});
export type AgentDashboard = z.infer<typeof AgentDashboardSchema>;

// ─── Live Monitor ──────────────────────────────────────────────────

export const LiveMonitorSchema = z.object({
  title: z.string().min(1),
  agentId: z.string().min(1),
  metrics: z.array(z.object({
    label: z.string().min(1),
    value: z.string().min(1),
    unit: z.string().optional(),
    threshold: z.number().optional(),
    severity: z.enum(['ok', 'warning', 'error']).optional(),
  })).min(1),
  sseUrl: z.string().optional(),
});
export type LiveMonitor = z.infer<typeof LiveMonitorSchema>;
