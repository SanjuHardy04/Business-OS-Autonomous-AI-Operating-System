import * as React from 'react';
import { api } from '../api/client';
import { BarChart3, TrendingUp, AlertTriangle, Download, PieChart, RefreshCw, DollarSign, Calendar, Layers, ChevronDown, ChevronUp } from 'lucide-react';

type TabId = 'overview' | 'breakdown' | 'forecast' | 'budgets' | 'export';

export default function CostAnalytics() {
  const [activeTab, setActiveTab] = React.useState<TabId>('overview');
  const [overview, setOverview] = React.useState<Awaited<ReturnType<typeof api.costAnalytics.overview>> | null>(null);
  const [trend, setTrend] = React.useState<Awaited<ReturnType<typeof api.costAnalytics.trend>>>([]);
  const [forecast, setForecast] = React.useState<Awaited<ReturnType<typeof api.costAnalytics.forecast>>>([]);
  const [agents, setAgents] = React.useState<Awaited<ReturnType<typeof api.costAnalytics.topAgents>>>([]);
  const [alerts, setAlerts] = React.useState<Awaited<ReturnType<typeof api.costAnalytics.budgetAlerts>>>([]);
  const [modelBreakdown, setModelBreakdown] = React.useState<Awaited<ReturnType<typeof api.costAnalytics.modelBreakdown>>>([]);
  const [agentBreakdown, setAgentBreakdown] = React.useState<Awaited<ReturnType<typeof api.costAnalytics.agentBreakdown>>>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [exportFormat, setExportFormat] = React.useState<'json' | 'csv'>('json');
  const [exportDays, setExportDays] = React.useState(30);
  const [exportContent, setExportContent] = React.useState<string | null>(null);

  const fetchAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [o, t, f, a, al, mb, ab] = await Promise.all([
        api.costAnalytics.overview(),
        api.costAnalytics.trend(30),
        api.costAnalytics.forecast(),
        api.costAnalytics.topAgents(10),
        api.costAnalytics.budgetAlerts(),
        api.costAnalytics.modelBreakdown(),
        api.costAnalytics.agentBreakdown(),
      ]);
      setOverview(o);
      setTrend(t);
      setForecast(f);
      setAgents(a);
      setAlerts(al);
      setModelBreakdown(mb);
      setAgentBreakdown(ab);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load cost analytics');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { fetchAll(); }, [fetchAll]);

  const handleExport = React.useCallback(async () => {
    try {
      const startDate = new Date(Date.now() - exportDays * 86400000).toISOString().slice(0, 10);
      const data = await api.costAnalytics.exportData({ format: exportFormat, startDate });
      setExportContent(typeof data === 'string' ? data : JSON.stringify(data, null, 2));
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Export failed');
    }
  }, [exportFormat, exportDays]);

  const tabs: { id: TabId; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <BarChart3 size={16} /> },
    { id: 'breakdown', label: 'Breakdown', icon: <Layers size={16} /> },
    { id: 'forecast', label: 'Forecast', icon: <TrendingUp size={16} /> },
    { id: 'budgets', label: 'Budgets', icon: <AlertTriangle size={16} /> },
    { id: 'export', label: 'Export', icon: <Download size={16} /> },
  ];

  if (error) {
    return (
      <div className="space-y-6 fade-in pb-16 select-none">
        <div className="flex items-center gap-3 mb-6">
          <DollarSign className="text-[var(--color-accent)]" size={28} />
          <div>
            <h1 className="text-2xl font-heading text-[var(--color-accent)] tracking-widest uppercase">Cost Analytics</h1>
            <p className="text-sm text-[var(--color-text-secondary)]">AI cost intelligence and forecasting</p>
          </div>
        </div>
        <div className="rounded-lg border border-[var(--color-border)] p-8 text-center">
          <AlertTriangle size={32} className="mx-auto mb-2 text-red-500" />
          <p className="text-red-500 mb-4">{error}</p>
          <button onClick={fetchAll} className="px-4 py-2 rounded bg-[var(--color-accent)] text-white text-sm cursor-pointer">Retry</button>
        </div>
      </div>
    );
  }

  const maxCost = Math.max(...trend.map(t => t.cost), 0.01);
  const maxForecast = Math.max(...forecast.map(f => f.projectedCost || f.actualCost), 0.01);
  const maxAgentCost = Math.max(...agents.map(a => a.totalCost), 0.01);
  const maxModelCost = Math.max(...modelBreakdown.map(m => m.totalCost), 0.01);
  const maxBudgetPct = Math.max(...alerts.map(a => a.monthlyPct), 0.01);

  return (
    <div className="space-y-6 fade-in pb-16 select-none">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <DollarSign className="text-[var(--color-accent)]" size={28} />
          <div>
            <h1 className="text-2xl font-heading text-[var(--color-accent)] tracking-widest uppercase">Cost Analytics</h1>
            <p className="text-sm text-[var(--color-text-secondary)]">AI cost intelligence and forecasting</p>
          </div>
        </div>
        <button onClick={fetchAll} className="p-2 rounded hover:bg-[var(--color-border)] transition-colors cursor-pointer" title="Refresh">
          <RefreshCw size={18} className={`text-[var(--color-text-secondary)] ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="flex gap-1 border-b border-[var(--color-border)]">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-3 text-sm border-b-2 transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'border-[var(--color-accent)] text-[var(--color-accent)]'
                : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text)]'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="flex items-center justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-[var(--color-accent)] border-t-transparent" />
        </div>
      )}

      {!loading && activeTab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard icon={<DollarSign size={20} />} label="Spend MTD" value={`$${overview.spendMTD.toFixed(2)}`} />
            <StatCard icon={<TrendingUp size={20} />} label="Projected EOM" value={`$${overview.projectedEOM.toFixed(2)}`} />
            <StatCard icon={<Calendar size={20} />} label="Avg Daily (7d)" value={`$${overview.avgDailyLast7Days.toFixed(2)}`} />
            <StatCard icon={<PieChart size={20} />} label="Savings" value={`${overview.savingsPct}%`} sub={`$${overview.totalSavings.toFixed(2)} saved`} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-lg border border-[var(--color-border)] p-4">
              <h3 className="text-sm font-heading text-[var(--color-text)] tracking-widest uppercase mb-4">30-Day Cost Trend</h3>
              <div className="h-48 flex items-end gap-[2px]">
                {trend.slice(-30).map((t, i) => (
                  <div key={i} className="flex-1 flex flex-col items-center group relative">
                    <div className="absolute bottom-full mb-1 hidden group-hover:block bg-[var(--color-bg)] border border-[var(--color-border)] px-2 py-1 rounded text-xs whitespace-nowrap z-10">
                      <span className="text-[var(--color-text-secondary)]">{t.date}: </span>
                      <span className="text-[var(--color-text)]">${t.cost.toFixed(2)}</span>
                    </div>
                    <div
                      className="w-full rounded-t transition-all cursor-pointer"
                      style={{
                        height: `${Math.max((t.cost / maxCost) * 100, 1)}%`,
                        backgroundColor: 'var(--color-accent)',
                        opacity: 0.7 + (t.cost / maxCost) * 0.3,
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-[var(--color-border)] p-4">
              <h3 className="text-sm font-heading text-[var(--color-text)] tracking-widest uppercase mb-4">Top Agents by Cost</h3>
              <div className="space-y-2">
                {agents.slice(0, 5).map((a, i) => (
                  <div key={a.agentId} className="flex items-center justify-between text-sm">
                    <span className="text-[var(--color-text-secondary)] truncate flex-1">
                      <span className="text-[var(--color-text)] mr-1">{i + 1}.</span>
                      {a.agentId}
                    </span>
                    <span className="ml-2 font-mono">${a.totalCost.toFixed(2)}</span>
                  </div>
                ))}
                {agents.length === 0 && <p className="text-sm text-[var(--color-text-secondary)]">No cost data yet</p>}
              </div>
            </div>
          </div>

          {alerts.filter(a => a.status !== 'ok').length > 0 && (
            <div className="rounded-lg border border-orange-500/30 p-4">
              <h3 className="text-sm font-heading text-orange-500 tracking-widest uppercase mb-3 flex items-center gap-2">
                <AlertTriangle size={14} /> Budget Alerts
              </h3>
              <div className="space-y-1">
                {alerts.filter(a => a.status !== 'ok').slice(0, 5).map(a => (
                  <div key={a.agentId} className="flex justify-between text-sm">
                    <span className="text-[var(--color-text-secondary)]">{a.agentId}</span>
                    <span className={a.status === 'critical' ? 'text-red-500' : 'text-orange-500'}>
                      {a.monthlyPct}% monthly used
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-lg border border-[var(--color-border)] p-4">
            <h3 className="text-sm font-heading text-[var(--color-text)] tracking-widest uppercase mb-2">Summary</h3>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
              <div><span className="text-[var(--color-text-secondary)]">All-time spend:</span> <span className="font-mono">${overview.totalSpendAllTime.toFixed(2)}</span></div>
              <div><span className="text-[var(--color-text-secondary)]">Total requests:</span> <span className="font-mono">{overview.totalRequests.toLocaleString()}</span></div>
              <div><span className="text-[var(--color-text-secondary)]">Active agents:</span> <span className="font-mono">{overview.activeAgents}</span></div>
              <div><span className="text-[var(--color-text-secondary)]">Active models:</span> <span className="font-mono">{overview.activeModels}</span></div>
            </div>
          </div>
        </div>
      )}

      {!loading && activeTab === 'breakdown' && (
        <div className="space-y-6">
          <div className="rounded-lg border border-[var(--color-border)] p-4">
            <h3 className="text-sm font-heading text-[var(--color-text)] tracking-widest uppercase mb-4">Per-Model Breakdown</h3>
            {modelBreakdown.length === 0 ? (
              <p className="text-sm text-[var(--color-text-secondary)]">No model breakdown data yet</p>
            ) : (
              <div className="space-y-2">
                {modelBreakdown.map(m => (
                  <div key={m.model} className="space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="text-[var(--color-text)]">{m.model}</span>
                      <span className="font-mono">${m.totalCost.toFixed(2)} ({m.totalRequests} calls)</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--color-border)] overflow-hidden">
                      <div className="h-full rounded-full transition-all" style={{ width: `${(m.totalCost / maxModelCost) * 100}%`, backgroundColor: 'var(--color-accent)' }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-lg border border-[var(--color-border)] p-4">
            <h3 className="text-sm font-heading text-[var(--color-text)] tracking-widest uppercase mb-4">Per-Agent Breakdown</h3>
            {agentBreakdown.length === 0 ? (
              <p className="text-sm text-[var(--color-text-secondary)]">No agent breakdown data yet</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-[var(--color-text-secondary)] border-b border-[var(--color-border)]">
                      <th className="text-left py-2 pr-4">Agent</th>
                      <th className="text-right py-2 px-4">Cost</th>
                      <th className="text-right py-2 px-4">Requests</th>
                    </tr>
                  </thead>
                  <tbody>
                    {agentBreakdown.map(a => (
                      <tr key={a.agentId} className="border-b border-[var(--color-border)]/50">
                        <td className="py-2 pr-4 text-[var(--color-text)]">{a.agentId}</td>
                        <td className="py-2 px-4 text-right font-mono">${a.totalCost.toFixed(2)}</td>
                        <td className="py-2 px-4 text-right font-mono">{a.totalRequests.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {!loading && activeTab === 'forecast' && (
        <div className="space-y-6">
          <div className="rounded-lg border border-[var(--color-border)] p-4">
            <h3 className="text-sm font-heading text-[var(--color-text)] tracking-widest uppercase mb-4">Cost Forecast (30-day projection)</h3>
            {forecast.length === 0 ? (
              <p className="text-sm text-[var(--color-text-secondary)]">Insufficient data for forecast</p>
            ) : (
              <div className="h-48 flex items-end gap-[2px]">
                {forecast.map((f, i) => {
                  const val = f.actualCost || f.projectedCost;
                  const isProjected = f.actualCost === 0;
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center group relative">
                      <div className="absolute bottom-full mb-1 hidden group-hover:block bg-[var(--color-bg)] border border-[var(--color-border)] px-2 py-1 rounded text-xs whitespace-nowrap z-10">
                        <span className="text-[var(--color-text-secondary)]">{f.date}: </span>
                        <span className="text-[var(--color-text)]">${val.toFixed(2)}{isProjected ? ' (proj)' : ''}</span>
                      </div>
                      <div
                        className="w-full rounded-t transition-all cursor-pointer"
                        style={{
                          height: `${Math.max((val / maxForecast) * 100, 1)}%`,
                          backgroundColor: isProjected ? 'var(--color-text-secondary)' : 'var(--color-accent)',
                          opacity: isProjected ? 0.5 : 0.8,
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            )}
            <div className="flex gap-4 mt-4 text-xs text-[var(--color-text-secondary)]">
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-[var(--color-accent)]" /> Actual</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-[var(--color-text-secondary)] opacity-50" /> Projected</span>
            </div>
          </div>
        </div>
      )}

      {!loading && activeTab === 'budgets' && (
        <div className="rounded-lg border border-[var(--color-border)] p-4">
          <h3 className="text-sm font-heading text-[var(--color-text)] tracking-widest uppercase mb-4">Budget Alerts & Usage</h3>
          {alerts.length === 0 ? (
            <p className="text-sm text-[var(--color-text-secondary)]">No budget data available</p>
          ) : (
            <div className="space-y-4">
              {alerts.map(a => (
                <div key={a.agentId} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="text-[var(--color-text)]">{a.agentId}</span>
                    <span className={`font-mono ${a.status === 'critical' ? 'text-red-500' : a.status === 'warning' ? 'text-orange-500' : 'text-green-500'}`}>
                      {a.monthlyPct}% monthly · ${a.spentThisMonth.toFixed(2)} / ${a.monthlyLimit.toFixed(2)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--color-border)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${(a.monthlyPct / Math.max(maxBudgetPct, 1)) * 100}%`,
                        backgroundColor: a.status === 'critical' ? '#ef4444' : a.status === 'warning' ? '#f97316' : '#22c55e',
                      }}
                    />
                  </div>
                  <div className="text-xs text-[var(--color-text-secondary)]">
                    Daily: ${a.spentToday.toFixed(2)} / ${a.dailyLimit.toFixed(2)} ({a.dailyPct}%)
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!loading && activeTab === 'export' && (
        <div className="space-y-6">
          <div className="rounded-lg border border-[var(--color-border)] p-4">
            <h3 className="text-sm font-heading text-[var(--color-text)] tracking-widest uppercase mb-4">Export Cost Data</h3>
            <div className="flex flex-wrap gap-4 items-end mb-4">
              <div>
                <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Format</label>
                <div className="flex gap-2">
                  <button onClick={() => setExportFormat('json')} className={`px-3 py-1.5 rounded text-sm cursor-pointer ${exportFormat === 'json' ? 'bg-[var(--color-accent)] text-white' : 'border border-[var(--color-border)] text-[var(--color-text-secondary)]'}`}>JSON</button>
                  <button onClick={() => setExportFormat('csv')} className={`px-3 py-1.5 rounded text-sm cursor-pointer ${exportFormat === 'csv' ? 'bg-[var(--color-accent)] text-white' : 'border border-[var(--color-border)] text-[var(--color-text-secondary)]'}`}>CSV</button>
                </div>
              </div>
              <div>
                <label className="block text-xs text-[var(--color-text-secondary)] mb-1">Days back</label>
                <input type="number" value={exportDays} onChange={e => setExportDays(Math.max(1, parseInt(e.target.value) || 30))} className="w-20 px-3 py-1.5 rounded border border-[var(--color-border)] bg-transparent text-sm" min={1} max={365} />
              </div>
              <button onClick={handleExport} className="px-4 py-1.5 rounded bg-[var(--color-accent)] text-white text-sm cursor-pointer flex items-center gap-2">
                <Download size={14} /> Export
              </button>
            </div>
            {exportContent && (
              <pre className="max-h-96 overflow-auto rounded border border-[var(--color-border)] p-4 text-xs font-mono text-[var(--color-text-secondary)] bg-black/5">
                {exportContent}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-[var(--color-accent)]">{icon}</span>
        <span className="text-xs text-[var(--color-text-secondary)] tracking-widest uppercase">{label}</span>
      </div>
      <div className="text-xl font-mono text-[var(--color-text)]">{value}</div>
      {sub && <div className="text-xs text-[var(--color-text-secondary)] mt-1">{sub}</div>}
    </div>
  );
}
