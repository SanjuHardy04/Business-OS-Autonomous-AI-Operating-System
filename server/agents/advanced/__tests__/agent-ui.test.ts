import { describe, it, expect } from 'bun:test';
import { AgentUiEngine, generateDashboard } from '../agent-ui';
import type { KpiCard, AgentTable, BarChart, LineChart, PieChart, AgentDashboard, LiveMonitor, StatusBadge, AgentUiComponent } from '../agent-ui-types';

const engine = new AgentUiEngine();

describe('AgentUiEngine', () => {
  describe('createKpiCardHtml', () => {
    it('renders a basic KPI card', () => {
      const kpi: KpiCard = { label: 'Revenue', value: '1,234', unit: '$' };
      const html = engine.createKpiCardHtml(kpi);
      expect(html).toContain('Revenue');
      expect(html).toContain('1,234');
      expect(html).toContain('aui-kpi');
    });

    it('renders trend indicators', () => {
      const kpi: KpiCard = { label: 'Users', value: '5K', unit: '', trend: 'up', trendValue: '+12%' };
      const html = engine.createKpiCardHtml(kpi);
      expect(html).toContain('↑');
      expect(html).toContain('aui-trend-up');
    });

    it('renders downward trend', () => {
      const kpi: KpiCard = { label: 'Errors', value: '42', trend: 'down', trendValue: '-8%' };
      const html = engine.createKpiCardHtml(kpi);
      expect(html).toContain('↓');
      expect(html).toContain('aui-trend-down');
    });

    it('renders sparkline when data provided', () => {
      const kpi: KpiCard = { label: 'Load', value: '78%', sparklineData: [10, 20, 30, 40, 50] };
      const html = engine.createKpiCardHtml(kpi);
      expect(html).toContain('<svg');
      expect(html).toContain('sparkline');
    });

    it('handles empty sparkline', () => {
      const kpi: KpiCard = { label: 'Load', value: '0%', sparklineData: [] };
      const html = engine.createKpiCardHtml(kpi);
      expect(html).not.toContain('polyline');
    });

    it('escapes HTML in label and value', () => {
      const kpi: KpiCard = { label: '<script>', value: '<b>1</b>' };
      const html = engine.createKpiCardHtml(kpi);
      expect(html).not.toContain('<script>');
      expect(html).not.toContain('<b>1</b>');
      expect(html).toContain('&lt;script&gt;');
    });
  });

  describe('createTableHtml', () => {
    it('renders a table with headers and rows', () => {
      const table: AgentTable = {
        headers: ['Name', 'Status', 'Region'],
        rows: [
          { cells: ['Agent-1', 'Active', 'US'] },
          { cells: ['Agent-2', 'Idle', 'EU'] },
        ],
      };
      const html = engine.createTableHtml(table);
      expect(html).toContain('Name');
      expect(html).toContain('Agent-1');
      expect(html).toContain('Agent-2');
      expect(html).toContain('aui-table');
    });

    it('renders status badges on rows', () => {
      const table: AgentTable = {
        headers: ['Name', 'Health'],
        rows: [
          { cells: ['Alice', 'OK'], status: { label: 'OK', status: 'ok' } },
          { cells: ['Bob', 'ERR'], status: { label: 'ERR', status: 'error' } },
        ],
      };
      const html = engine.createTableHtml(table);
      expect(html).toContain('aui-badge-ok');
      expect(html).toContain('aui-badge-error');
    });

    it('handles single row', () => {
      const table: AgentTable = {
        headers: ['X'],
        rows: [{ cells: ['only'] }],
      };
      const html = engine.createTableHtml(table);
      expect(html).toContain('only');
    });
  });

  describe('createBarChartHtml', () => {
    it('renders bars for each value', () => {
      const chart: BarChart = { labels: ['A', 'B', 'C'], values: [10, 20, 30] };
      const html = engine.createBarChartHtml(chart);
      expect(html).toContain('A');
      expect(html).toContain('B');
      expect(html).toContain('C');
      expect(html).toContain('aui-card');
    });

    it('renders with custom color', () => {
      const chart: BarChart = { labels: ['X'], values: [100], color: '#ff0000' };
      const html = engine.createBarChartHtml(chart);
      expect(html).toContain('#ff0000');
    });

    it('handles zero values', () => {
      const chart: BarChart = { labels: ['A'], values: [0] };
      const html = engine.createBarChartHtml(chart);
      expect(html).toContain('A');
    });
  });

  describe('createLineChartHtml', () => {
    it('renders a line chart with SVG', () => {
      const chart: LineChart = { labels: ['Jan', 'Feb'], values: [10, 20] };
      const html = engine.createLineChartHtml(chart);
      expect(html).toContain('<svg');
      expect(html).toContain('polyline');
    });

    it('renders filler area when fill is true', () => {
      const chart: LineChart = { labels: ['A', 'B'], values: [5, 15], fill: true };
      const html = engine.createLineChartHtml(chart);
      expect(html).toContain('fill-opacity');
    });

    it('handles single data point', () => {
      const chart: LineChart = { values: [42] };
      const html = engine.createLineChartHtml(chart);
      expect(html).toContain('Not enough data points');
    });

    it('handles all same values', () => {
      const chart: LineChart = { labels: ['A', 'B', 'C'], values: [50, 50, 50] };
      const html = engine.createLineChartHtml(chart);
      expect(html).toContain('<svg');
    });

    it('renders with custom color', () => {
      const chart: LineChart = { labels: ['A', 'B'], values: [1, 2], color: '#00ff00' };
      const html = engine.createLineChartHtml(chart);
      expect(html).toContain('#00ff00');
    });
  });

  describe('createPieChartHtml', () => {
    it('renders SVG slices', () => {
      const chart: PieChart = { labels: ['X', 'Y'], values: [30, 70] };
      const html = engine.createPieChartHtml(chart);
      expect(html).toContain('<svg');
      expect(html).toContain('<path');
    });

    it('renders legend', () => {
      const chart: PieChart = { labels: ['Alpha', 'Beta', 'Gamma'], values: [10, 20, 30] };
      const html = engine.createPieChartHtml(chart);
      expect(html).toContain('Alpha');
      expect(html).toContain('Beta');
    });

    it('handles zero total', () => {
      const chart: PieChart = { labels: ['A', 'B'], values: [0, 0] };
      const html = engine.createPieChartHtml(chart);
      expect(html).toContain('No data');
    });

    it('handles single slice', () => {
      const chart: PieChart = { labels: ['Only'], values: [100] };
      const html = engine.createPieChartHtml(chart);
      expect(html).toContain('<path');
    });

    it('uses custom colors', () => {
      const colors = ['#ff0000', '#00ff00'];
      const chart: PieChart = { labels: ['A', 'B'], values: [50, 50], colors };
      const html = engine.createPieChartHtml(chart);
      expect(html).toContain('#ff0000');
      expect(html).toContain('#00ff00');
    });
  });

  describe('createDashboardHtml', () => {
    it('generates a full HTML page', () => {
      const dashboard: AgentDashboard = {
        title: 'Test Dashboard',
        agentId: 'agent-1',
        sections: [
          {
            title: 'Overview',
            cols: 2,
            components: [
              { type: 'kpi-card' as const, data: { label: 'Users', value: '1K' } },
              { type: 'kpi-card' as const, data: { label: 'Revenue', value: '$5K', trend: 'up' } },
            ],
          },
        ],
      };
      const html = engine.createDashboardHtml(dashboard);
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('Test Dashboard');
      expect(html).toContain('Overview');
      expect(html).toContain('1K');
      expect(html).toContain('$5K');
      expect(html).toContain('</html>');
    });

    it('includes refresh meta tag when interval provided', () => {
      const dashboard: AgentDashboard = {
        title: 'Live',
        agentId: 'a1',
        refreshInterval: 30,
        sections: [
          { title: 'Status', cols: 1, components: [{ type: 'kpi-card', data: { label: 'X', value: '1' } }] },
        ],
      };
      const html = engine.createDashboardHtml(dashboard);
      expect(html).toContain('http-equiv="refresh"');
      expect(html).toContain('content="30"');
    });

    it('renders all component types in sections', () => {
      const dashboard: AgentDashboard = {
        title: 'Full Dashboard',
        agentId: 'agent-full',
        sections: [
          {
            title: 'Metrics',
            cols: 2,
            components: [
              { type: 'kpi-card', data: { label: 'KPI', value: '99' } },
              { type: 'bar-chart', data: { labels: ['A'], values: [10] } },
              { type: 'line-chart', data: { labels: ['A', 'B'], values: [10, 20] } },
              { type: 'pie-chart', data: { labels: ['X', 'Y'], values: [30, 70] } },
              { type: 'table', data: { headers: ['Name'], rows: [{ cells: ['Test'] }] } },
              { type: 'status-list', data: { items: [{ label: 'OK', status: 'ok' }] } },
              { type: 'html', data: { html: '<b>custom</b>' } },
            ],
          },
        ],
      };
      const html = engine.createDashboardHtml(dashboard);
      expect(html).toContain('<b>custom</b>');
      expect(html).toContain('aui-badge-ok');
      expect(html).toContain('KPI');
    });
  });

  describe('createLiveMonitorHtml', () => {
    it('generates a live monitor page', () => {
      const monitor: LiveMonitor = {
        title: 'Agent Monitor',
        agentId: 'agent-1',
        metrics: [
          { label: 'CPU', value: '45%', severity: 'ok' },
          { label: 'Memory', value: '2.1GB', threshold: 4, severity: 'warning' },
        ],
      };
      const html = engine.createLiveMonitorHtml(monitor);
      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('Agent Monitor');
      expect(html).toContain('45%');
      expect(html).toContain('2.1GB');
      expect(html).toContain('aui-badge-ok');
      expect(html).toContain('aui-badge-warning');
    });

    it('includes SSE script when sseUrl provided', () => {
      const monitor: LiveMonitor = {
        title: 'SSE Monitor',
        agentId: 'agent-2',
        metrics: [{ label: 'Temp', value: '36C', severity: 'ok' }],
        sseUrl: '/events',
      };
      const html = engine.createLiveMonitorHtml(monitor);
      expect(html).toContain('EventSource');
      expect(html).toContain('/events');
    });

    it('uses meta refresh when no SSE URL', () => {
      const monitor: LiveMonitor = {
        title: 'Polling',
        agentId: 'a3',
        metrics: [{ label: 'X', value: '1' }],
      };
      const html = engine.createLiveMonitorHtml(monitor);
      expect(html).toContain('http-equiv="refresh"');
    });

    it('handles empty metrics gracefully', () => {
      const monitor: LiveMonitor = {
        title: 'Empty',
        agentId: 'a4',
        metrics: [],
      };
      const html = engine.createLiveMonitorHtml(monitor);
      expect(html).toContain('Empty');
    });

    it('handles error severity', () => {
      const monitor: LiveMonitor = {
        title: 'Critical',
        agentId: 'a5',
        metrics: [{ label: 'Disk', value: 'FAIL', severity: 'error' }],
      };
      const html = engine.createLiveMonitorHtml(monitor);
      expect(html).toContain('aui-badge-error');
    });
  });

  describe('createComponentHtml', () => {
    it('renders any component type as fragment', () => {
      const comp: AgentUiComponent = { type: 'kpi-card', data: { label: 'Test', value: '123' } };
      const html = engine.createComponentHtml(comp);
      expect(html).toContain('Test');
      expect(html).not.toContain('<!DOCTYPE');
    });

    it('renders status-list', () => {
      const comp: AgentUiComponent = {
        type: 'status-list',
        data: { items: [{ label: 'OK', status: 'ok' }, { label: 'ERR', status: 'error' }] },
      };
      const html = engine.createComponentHtml(comp);
      expect(html).toContain('aui-badge-ok');
      expect(html).toContain('aui-badge-error');
    });

    it('renders HTML component directly', () => {
      const comp: AgentUiComponent = { type: 'html', data: { html: '<marquee>hi</marquee>' } };
      const html = engine.createComponentHtml(comp);
      expect(html).toContain('<marquee>hi</marquee>');
    });
  });

  describe('security: HTML escaping', () => {
    it('escapes XSS in KPI values', () => {
      const kpi: KpiCard = { label: 'X', value: '<img src=x onerror=alert(1)>' };
      const html = engine.createKpiCardHtml(kpi);
      expect(html).not.toContain('<img');
      expect(html).toContain('&lt;img');
    });

    it('escapes XSS in table cells', () => {
      const table: AgentTable = {
        headers: ['Name'],
        rows: [{ cells: ['<script>evil()</script>'] }],
      };
      const html = engine.createTableHtml(table);
      expect(html).not.toContain('<script>');
      expect(html).toContain('&lt;script&gt;');
    });

    it('escapes XSS in chart labels', () => {
      const chart: BarChart = { labels: ['<script>'], values: [10] };
      const html = engine.createBarChartHtml(chart);
      expect(html).not.toContain('<script>');
    });

    it('escapes XSS in dashboard title', () => {
      const dashboard: AgentDashboard = {
        title: '<script>bad()</script>',
        agentId: 'a1',
        sections: [
          { title: 'Safe', cols: 1, components: [{ type: 'kpi-card', data: { label: 'X', value: '1' } }] },
        ],
      };
      const html = engine.createDashboardHtml(dashboard);
      expect(html).not.toContain('<script>');
    });
  });
});
