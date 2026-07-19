import { randomUUID } from 'crypto';
import type {
  KpiCard, AgentTable, BarChart, LineChart, PieChart,
  StatusBadge, AgentDashboard, LiveMonitor, AgentUiComponent,
} from './agent-ui-types';

// ─── Helpers ────────────────────────────────────────────────────

function esc(s: unknown): string {
  const str = String(s ?? '');
  return str.replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );
}

function pct(val: number, max: number): number {
  return max > 0 ? Math.min((val / max) * 100, 100) : 0;
}

// ─── Dashboard Generator ─────────────────────────────────────────

export function generateDashboard(dashboard: AgentDashboard): string {
  const sections = dashboard.sections.map(s => renderSection(s)).join('\n');
  const refresh = dashboard.refreshInterval
    ? `<meta http-equiv="refresh" content="${dashboard.refreshInterval}">`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(dashboard.title)}</title>
${refresh}
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #e2e8f0; padding: 24px; }
h1 { font-size: 1.5rem; font-weight: 600; margin-bottom: 24px; color: #f8fafc; }
h2 { font-size: 1.125rem; font-weight: 500; margin-bottom: 12px; color: #94a3b8; }
.aui-section { margin-bottom: 32px; }
.aui-grid { display: grid; gap: 16px; }
.aui-card { background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 16px; }
.aui-kpi { display: flex; flex-direction: column; gap: 4px; }
.aui-kpi-label { font-size: 0.75rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; }
.aui-kpi-value { font-size: 1.75rem; font-weight: 700; }
.aui-kpi-unit { font-size: 1rem; font-weight: 400; color: #94a3b8; margin-left: 4px; }
.aui-kpi-footer { display: flex; align-items: center; gap: 6px; font-size: 0.8125rem; }
.aui-trend-up { color: #22c55e; }
.aui-trend-down { color: #ef4444; }
.aui-trend-flat { color: #94a3b8; }
.aui-table { width: 100%; border-collapse: collapse; font-size: 0.8125rem; }
.aui-table th { text-align: left; padding: 8px 12px; border-bottom: 2px solid #334155; color: #94a3b8; font-weight: 500; font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }
.aui-table td { padding: 8px 12px; border-bottom: 1px solid #1e293b; }
.aui-table tr:hover td { background: #1e293b; }
.aui-badge { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 9999px; font-size: 0.6875rem; font-weight: 500; }
.aui-badge-ok { background: #052e16; color: #22c55e; border: 1px solid #166534; }
.aui-badge-warning { background: #422006; color: #facc15; border: 1px solid #854d0e; }
.aui-badge-error { background: #450a0a; color: #ef4444; border: 1px solid #991b1b; }
.aui-badge-info { background: #0c4a6e; color: #38bdf8; border: 1px solid #075985; }
.aui-badge-neutral { background: #1e293b; color: #94a3b8; border: 1px solid #334155; }
.sparkline { display: inline-block; vertical-align: middle; margin-left: 8px; }
</style>
</head>
<body>
<h1>${esc(dashboard.title)}</h1>
<div class="aui-dashboard" data-agent="${esc(dashboard.agentId)}">
${sections}
</div>
</body>
</html>`;
}

function renderSection(section: { title: string; cols: number; components: AgentUiComponent[] }): string {
  const cols = `grid-template-columns: repeat(${section.cols}, 1fr)`;
  const cards = section.components.map(c => renderComponent(c)).join('\n');
  return `<div class="aui-section">
<h2>${esc(section.title)}</h2>
<div class="aui-grid" style="${cols}">
${cards}
</div>
</div>`;
}

function renderComponent(comp: AgentUiComponent): string {
  switch (comp.type) {
    case 'kpi-card': return renderKpiCard(comp.data);
    case 'table': return renderStatusTable(comp.data);
    case 'bar-chart': return renderBarChart(comp.data);
    case 'line-chart': return renderLineChart(comp.data);
    case 'pie-chart': return renderPieChart(comp.data);
    case 'status-list': return renderStatusList(comp.data.items);
    case 'html': return comp.data.html;
  }
}

// ─── KPI Card ─────────────────────────────────────────────────────

function renderKpiCard(kpi: KpiCard): string {
  const trendIcon = kpi.trend === 'up' ? '↑' : kpi.trend === 'down' ? '↓' : '→';
  const trendClass = kpi.trend === 'up' ? 'aui-trend-up' : kpi.trend === 'down' ? 'aui-trend-down' : 'aui-trend-flat';
  const sparkline = kpi.sparklineData ? renderSparklineSvg(kpi.sparklineData, kpi.color) : '';

  return `<div class="aui-card aui-kpi">
<div class="aui-kpi-label">${esc(kpi.label)}</div>
<div><span class="aui-kpi-value"${kpi.color ? ` style="color:${kpi.color}"` : ''}>${esc(kpi.value)}</span>${kpi.unit ? `<span class="aui-kpi-unit">${esc(kpi.unit)}</span>` : ''}</div>
<div class="aui-kpi-footer">
${kpi.trend ? `<span class="${trendClass}">${trendIcon} ${kpi.trendValue ? esc(kpi.trendValue) : ''}</span>` : ''}
${sparkline}
</div>
</div>`;
}

function renderSparklineSvg(data: number[], color = '#22c55e'): string {
  if (data.length < 2) return '';
  const w = 60; const h = 20;
  const max = Math.max(...data, 1);
  const points = data.map((v, i) => `${((i / (data.length - 1)) * w).toFixed(1)},${(h - (v / max) * h * 0.8 - 2).toFixed(1)}`).join(' ');
  return `<svg class="sparkline" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline points="${points}" fill="none" stroke="${color}" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
}

// ─── Status Badge ─────────────────────────────────────────────────

function renderBadge(badge: StatusBadge): string {
  return `<span class="aui-badge aui-badge-${badge.status}">${esc(badge.label)}</span>`;
}

// ─── Table ────────────────────────────────────────────────────────

function renderStatusTable(table: AgentTable): string {
  const thead = table.headers.map(h => `<th>${esc(h)}</th>`).join('');
  const tbody = table.rows.map(row => {
    const cells = row.cells.map(c => `<td>${row.status ? renderBadge({ label: c, status: row.status.status }) : esc(c)}</td>`).join('');
    return `<tr>${cells}</tr>`;
  }).join('');
  return `<div class="aui-card"><table class="aui-table"><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table></div>`;
}

// ─── Status List ──────────────────────────────────────────────────

function renderStatusList(items: StatusBadge[]): string {
  const badges = items.map(b => renderBadge(b)).join(' ');
  return `<div class="aui-card" style="display:flex;flex-wrap:wrap;gap:8px">${badges}</div>`;
}

// ─── Bar Chart ────────────────────────────────────────────────────

function renderBarChart(chart: BarChart): string {
  const h = chart.height ?? 160;
  const max = Math.max(...chart.values, 1);
  const barW = Math.max(20, Math.min(60, (600 / chart.values.length) - 4));
  const bars = chart.values.map((v, i) => {
    const ph = pct(v, max);
    const color = chart.color ? esc(chart.color) : '#3b82f6';
    return `<div style="display:flex;flex-direction:column;align-items:center;flex:1">
<div style="width:${barW}px;height:${ph}%;background:${color};border-radius:4px 4px 0 0;min-height:2px;transition:height .3s"></div>
<div style="font-size:0.6875rem;color:#64748b;margin-top:6px;white-space:nowrap">${esc(chart.labels[i] ?? '')}</div>
</div>`;
  }).join('');
  return `<div class="aui-card"><div style="display:flex;align-items:flex-end;height:${h}px;gap:2px">${bars}</div></div>`;
}

// ─── Line Chart ───────────────────────────────────────────────────

function renderLineChart(chart: LineChart): string {
  const h = chart.height ?? 160;
  const w = 600;
  const data = chart.values;
  const len = data.length;
  if (len < 2) return `<div class="aui-card"><p style="color:#64748b;font-size:0.8125rem">Not enough data points</p></div>`;
  const max = Math.max(...data, 1);
  const padding = { top: 10, bottom: 20, left: 0, right: 0 };
  const chartH = h - padding.top - padding.bottom;

  const points = data.map((v, i) =>
    `${((i / (len - 1)) * (w - padding.left - padding.right) + padding.left).toFixed(1)},${(chartH - (v / max) * chartH * 0.85 + padding.top).toFixed(1)}`
  ).join(' ');
  const color = chart.color ?? '#3b82f6';

  const labels = chart.labels?.map((l, i) => {
    const x = ((i / (len - 1)) * (w - padding.left - padding.right) + padding.left).toFixed(1);
    return `<text x="${x}" y="${h - 4}" text-anchor="middle" fill="#64748b" font-size="10">${esc(l)}</text>`;
  }).join('') ?? '';

  return `<div class="aui-card"><svg viewBox="0 0 ${w} ${h}" style="width:100%;height:${h}px;overflow:visible">
<polyline points="${points}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>
${chart.fill ? `<polyline points="${padding.left},${chartH + padding.top} ${points} ${(w - padding.right).toFixed(1)},${chartH + padding.top}" fill="${color}" fill-opacity="0.08" stroke="none"/>` : ''}
${labels}
</svg></div>`;
}

// ─── Pie Chart ────────────────────────────────────────────────────

function renderPieChart(chart: PieChart): string {
  const total = chart.values.reduce((a, b) => a + b, 0);
  if (total === 0) return `<div class="aui-card"><p style="color:#64748b;font-size:0.8125rem">No data</p></div>`;
  const size = chart.size ?? 160;
  const cx = size / 2; const cy = size / 2; const r = size / 2 - 10;
  const colorsDefault = ['#3b82f6', '#22c55e', '#facc15', '#ef4444', '#a855f7', '#06b6d4', '#f97316', '#ec4899'];
  const colors = chart.colors ?? colorsDefault;

  let cumulative = 0;
  const slices = chart.values.map((v, i) => {
    const pctVal = v / total;
    const angle = pctVal * 360;
    if (angle === 0) return '';
    const startAngle = cumulative / total * 360 - 90;
    const endAngle = (cumulative + v) / total * 360 - 90;
    cumulative += v;
    const startRad = startAngle * Math.PI / 180;
    const endRad = endAngle * Math.PI / 180;
    const x1 = cx + r * Math.cos(startRad);
    const y1 = cy + r * Math.sin(startRad);
    const x2 = cx + r * Math.cos(endRad);
    const y2 = cy + r * Math.sin(endRad);
    const largeArc = angle > 180 ? 1 : 0;
    const color = colors[i % colors.length];
    return `<path d="M${cx},${cy} L${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 ${largeArc},1 ${x2.toFixed(1)},${y2.toFixed(1)} Z" fill="${color}" stroke="#0f172a" stroke-width="2"/>`;
  }).join('');

  const legend = chart.labels.map((l, i) => {
    const color = colors[i % colors.length];
    return `<div style="display:flex;align-items:center;gap:6px;font-size:0.75rem"><span style="width:8px;height:8px;border-radius:2px;background:${color};flex-shrink:0"></span>${esc(l)}</div>`;
  }).join('');

  return `<div class="aui-card" style="display:flex;align-items:center;gap:16px">
<svg viewBox="0 0 ${size} ${size}" style="width:${size}px;height:${size}px;flex-shrink:0">${slices}</svg>
<div style="display:flex;flex-direction:column;gap:4px">${legend}</div>
</div>`;
}

// ─── Live Monitor ─────────────────────────────────────────────────

export function generateLiveMonitor(monitor: LiveMonitor): string {
  const sseScript = monitor.sseUrl
    ? `<script>
const evtSource = new EventSource("${esc(monitor.sseUrl)}");
evtSource.onmessage = (e) => {
  try {
    const data = JSON.parse(e.data);
    for (const [key, val] of Object.entries(data)) {
      const el = document.getElementById("metric-" + key);
      if (el) el.textContent = String(val);
    }
  } catch {}
};
</script>`
    : '';

  const rows = monitor.metrics.map(m => {
    const badgeClass = m.severity === 'error' ? 'aui-badge-error'
      : m.severity === 'warning' ? 'aui-badge-warning'
      : 'aui-badge-ok';
    const threshold = m.threshold != null ? `${m.threshold} ${m.unit ?? ''}` : '';
    return `<div class="aui-card aui-kpi">
<div class="aui-kpi-label">${esc(m.label)}</div>
<div><span class="aui-kpi-value" id="metric-${esc(m.label)}">${esc(m.value)}</span>${m.unit ? `<span class="aui-kpi-unit">${esc(m.unit)}</span>` : ''}</div>
<div class="aui-kpi-footer">
<span class="aui-badge ${badgeClass}">${esc(m.severity ?? 'ok')}</span>
${threshold ? `<span style="color:#64748b;font-size:0.75rem;margin-left:8px">threshold: ${esc(threshold)}</span>` : ''}
</div>
</div>`;
  }).join('\n');

  const refresh = monitor.sseUrl ? '' : '<meta http-equiv="refresh" content="5">';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(monitor.title)}</title>
${refresh}
<style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #e2e8f0; padding: 24px; }
h1 { font-size: 1.25rem; font-weight: 600; margin-bottom: 16px; color: #f8fafc; }
.aui-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
.aui-card { background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 16px; }
.aui-kpi { display: flex; flex-direction: column; gap: 4px; }
.aui-kpi-label { font-size: 0.75rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; }
.aui-kpi-value { font-size: 1.5rem; font-weight: 700; }
.aui-kpi-unit { font-size: 0.875rem; font-weight: 400; color: #94a3b8; margin-left: 4px; }
.aui-kpi-footer { display: flex; align-items: center; gap: 6px; margin-top: 4px; }
.aui-badge { display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 9999px; font-size: 0.6875rem; font-weight: 500; }
.aui-badge-ok { background: #052e16; color: #22c55e; border: 1px solid #166534; }
.aui-badge-warning { background: #422006; color: #facc15; border: 1px solid #854d0e; }
.aui-badge-error { background: #450a0a; color: #ef4444; border: 1px solid #991b1b; }
</style>
</head>
<body>
<h1>${esc(monitor.title)}</h1>
<div class="aui-grid" data-agent="${esc(monitor.agentId)}">${rows}</div>
${sseScript}
</body>
</html>`;
}

// ─── Standalone Component (HTML fragment) ─────────────────────────

export function generateComponentHtml(comp: AgentUiComponent): string {
  return renderComponent(comp);
}

// ─── Agent UI Engine (facade) ────────────────────────────────────

export class AgentUiEngine {
  createDashboardHtml(dashboard: AgentDashboard): string {
    return generateDashboard(dashboard);
  }

  createLiveMonitorHtml(monitor: LiveMonitor): string {
    return generateLiveMonitor(monitor);
  }

  createKpiCardHtml(kpi: KpiCard): string {
    return renderKpiCard(kpi);
  }

  createTableHtml(table: AgentTable): string {
    return renderStatusTable(table);
  }

  createBarChartHtml(chart: BarChart): string {
    return renderBarChart(chart);
  }

  createLineChartHtml(chart: LineChart): string {
    return renderLineChart(chart);
  }

  createPieChartHtml(chart: PieChart): string {
    return renderPieChart(chart);
  }

  createComponentHtml(comp: AgentUiComponent): string {
    return generateComponentHtml(comp);
  }
}

export const agentUiEngine = new AgentUiEngine();
