import * as React from 'react';
import { AlertTriangle, CheckCircle, XCircle, Shield, BarChart3, Settings, RefreshCw, Loader2, TrendingDown, Activity, Eye, EyeOff, Sliders, Brain } from 'lucide-react';
import { api } from '../api/client';

type FleetSummary = {
  totalChecks: number; avgConfidence: number; totalPassed: number;
  totalPassedWithWarning: number; totalFlagged: number; totalBlocked: number;
  blockRate: number; warningRate: number; avgDurationMs: number;
  byRiskLevel: Record<string, number>; byAgent: Record<string, { checks: number; blocked: number; avgConfidence: number }>;
  lastChecked: string; autoTuneEnabled: boolean; thresholds: Record<string, number>; enabled: boolean;
};

type Config = Record<string, unknown>;

export function HallucinationDashboard() {
  const [summary, setSummary] = React.useState<FleetSummary | null>(null);
  const [config, setConfig] = React.useState<Config | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState<'overview' | 'config' | 'agents'>('overview');
  const [tuningResult, setTuningResult] = React.useState<string[] | null>(null);

  const fetchData = React.useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      api.hallucination.summary().catch(e => { throw new Error(`Summary: ${e.message}`); }),
      api.hallucination.config().catch(e => { throw new Error(`Config: ${e.message}`); }),
    ])
      .then(([s, c]) => { setSummary(s); setConfig(c); })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(() => { fetchData(); }, [fetchData]);

  const handleAutoTune = async () => {
    try {
      const result = await api.hallucination.autoTune();
      setTuningResult(result.adjustments);
      fetchData();
    } catch (e: any) {
      setTuningResult([`Error: ${e.message}`]);
    }
  };

  const handleToggle = async () => {
    if (!config) return;
    try {
      const updated = await api.hallucination.updateConfig({ enabled: !(config as any).enabled });
      setConfig(updated);
    } catch (e: any) {
      setError(e.message);
    }
  };

  if (loading && !summary) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="size-6 animate-spin text-[var(--color-muted)]" />
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <AlertTriangle className="size-8 text-red-500" />
        <div className="text-sm text-red-500">{error}</div>
        <button onClick={fetchData} className="px-3 py-1.5 text-xs rounded-lg bg-[var(--color-surface-secondary)] hover:bg-[var(--color-border)] transition-colors">Retry</button>
      </div>
    );
  }

  const s = summary!;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Brain className="size-6 text-cyan-500" />
          <h1 className="text-lg font-bold text-[var(--color-text)]">Hallucination Prevention System</h1>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleAutoTune} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-[var(--color-surface-secondary)] hover:bg-[var(--color-border)] transition-colors">
            <Sliders className="size-3.5" /> Run Auto-Tune
          </button>
          <button onClick={fetchData} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-[var(--color-surface-secondary)] hover:bg-[var(--color-border)] transition-colors">
            <RefreshCw className="size-3.5" /> Refresh
          </button>
          {config && (
            <button onClick={handleToggle} className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg transition-colors ${
              (config as any).enabled ? 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-600' : 'bg-red-100 dark:bg-red-950/30 text-red-600'
            }`}>
              {(config as any).enabled ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
              {(config as any).enabled ? 'Enabled' : 'Disabled'}
            </button>
          )}
        </div>
      </div>

      {tuningResult && (
        <div className={`p-3 rounded-lg border text-xs ${tuningResult.length > 0 && !tuningResult[0].startsWith('Error')
          ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
          : 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300'}`}>
          <div className="font-semibold mb-1">Auto-Tune Result</div>
          {tuningResult.map((r, i) => <div key={i}>{r}</div>)}
        </div>
      )}

      <div className="flex gap-2 border-b border-[var(--color-border)] pb-2">
        {(['overview', 'config', 'agents'] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-t-lg transition-colors capitalize ${
              activeTab === tab ? 'bg-[var(--color-surface)] text-[var(--color-text)] border border-b-0 border-[var(--color-border)]' : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
            }`}>{tab}</button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard icon={BarChart3} label="Total Checks" value={s.totalChecks.toLocaleString()} color="text-blue-500" />
            <StatCard icon={CheckCircle} label="Passed" value={s.totalPassed.toLocaleString()} sub={`${s.totalPassedWithWarning} with warning`} color="text-emerald-500" />
            <StatCard icon={AlertTriangle} label="Flagged" value={s.totalFlagged.toLocaleString()} sub={`${s.blockRate}% block rate`} color="text-amber-500" />
            <StatCard icon={XCircle} label="Blocked" value={s.totalBlocked.toLocaleString()} sub={`Avg ${(s.avgDurationMs / 1000).toFixed(1)}s`} color="text-red-500" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
              <div className="text-xs font-semibold text-[var(--color-text)] mb-3">Confidence Score</div>
              <div className="flex items-end gap-2">
                <span className={`text-3xl font-bold ${s.avgConfidence >= 0.70 ? 'text-emerald-500' : s.avgConfidence >= 0.50 ? 'text-amber-500' : 'text-red-500'}`}>
                  {(s.avgConfidence * 100).toFixed(0)}%
                </span>
                <span className="text-xs text-[var(--color-muted)] mb-1">fleet average</span>
              </div>
              <div className="mt-3 flex gap-2">
                {s.byRiskLevel && Object.entries(s.byRiskLevel).map(([level, count]) => (
                  <span key={level} className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium capitalize ${
                    level === 'critical' ? 'bg-red-100 dark:bg-red-950/30 text-red-600' :
                    level === 'high' ? 'bg-orange-100 dark:bg-orange-950/30 text-orange-600' :
                    level === 'medium' ? 'bg-yellow-100 dark:bg-yellow-950/30 text-yellow-600' :
                    'bg-green-100 dark:bg-green-950/30 text-green-600'
                  }`}>{level}: {count}</span>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
              <div className="text-xs font-semibold text-[var(--color-text)] mb-3">Thresholds</div>
              <div className="space-y-2">
                {Object.entries(s.thresholds || {}).map(([key, val]) => (
                  <div key={key} className="flex justify-between text-xs">
                    <span className="text-[var(--color-muted)] capitalize">{key.replace(/([A-Z])/g, ' $1')}</span>
                    <span className="font-medium text-[var(--color-text)]">{(val as number * 100).toFixed(0)}%</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 text-xs text-[var(--color-muted)]">
                Auto-tune: {s.autoTuneEnabled ? 'Enabled' : 'Disabled'} | Last check: {s.lastChecked ? new Date(s.lastChecked).toLocaleString() : 'Never'}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <div className="text-xs font-semibold text-[var(--color-text)] mb-3">Per-Agent Breakdown</div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {Object.entries(s.byAgent || {}).sort((a, b) => b[1].checks - a[1].checks).map(([id, data]) => (
                <div key={id} className="flex items-center justify-between py-1 border-b border-[var(--color-border)] last:border-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-[var(--color-text)] truncate max-w-[160px]">{id}</span>
                    <span className={`text-[10px] px-1 py-0.5 rounded font-medium ${
                      data.blocked > 5 ? 'bg-red-100 dark:bg-red-950/30 text-red-600' :
                      data.blocked > 0 ? 'bg-amber-100 dark:bg-amber-950/30 text-amber-600' :
                      'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-600'
                    }`}>{data.blocked} blocked</span>
                  </div>
                  <div className="flex items-center gap-3 text-[10px] text-[var(--color-muted)]">
                    <span>{data.checks} checks</span>
                    <span className={`font-medium ${data.avgConfidence >= 0.70 ? 'text-emerald-500' : data.avgConfidence >= 0.50 ? 'text-amber-500' : 'text-red-500'}`}>
                      {(data.avgConfidence * 100).toFixed(0)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'config' && config && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-4">
          <div className="flex items-center gap-2">
            <Settings className="size-4 text-cyan-500" />
            <span className="text-xs font-semibold text-[var(--color-text)]">Configuration</span>
          </div>
          <pre className="text-xs text-[var(--color-muted)] overflow-auto max-h-96 bg-[var(--color-bg)] p-3 rounded-lg">
            {JSON.stringify(config, null, 2)}
          </pre>
        </div>
      )}

      {activeTab === 'agents' && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div className="text-xs font-semibold text-[var(--color-text)] mb-3">All Tracked Agents</div>
          {s.byAgent && Object.keys(s.byAgent).length > 0 ? (
            <div className="space-y-1.5">
              {Object.entries(s.byAgent).sort((a, b) => b[1].checks - a[1].checks).map(([id, data]) => (
                <div key={id} className="flex items-center justify-between py-2 border-b border-[var(--color-border)] last:border-0">
                  <div>
                    <div className="text-xs font-medium text-[var(--color-text)]">{id}</div>
                    <div className="text-[10px] text-[var(--color-muted)]">{data.checks} checks, {data.blocked} blocked</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-20 h-1.5 bg-[var(--color-bg)] rounded-full overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${
                        data.avgConfidence >= 0.70 ? 'bg-emerald-500' : data.avgConfidence >= 0.50 ? 'bg-amber-500' : 'bg-red-500'
                      }`} style={{ width: `${data.avgConfidence * 100}%` }} />
                    </div>
                    <span className={`text-xs font-medium w-10 text-right ${
                      data.avgConfidence >= 0.70 ? 'text-emerald-500' : data.avgConfidence >= 0.50 ? 'text-amber-500' : 'text-red-500'
                    }`}>{(data.avgConfidence * 100).toFixed(0)}%</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-[var(--color-muted)] text-center py-8">No agent data yet. Run some AI agent calls to populate.</div>
          )}
        </div>
      )}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, sub, color }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; sub?: string; color: string }) {
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="flex items-center gap-1.5 mb-1">
        <Icon className={`size-3.5 ${color}`} />
        <span className="text-[10px] font-medium text-[var(--color-muted)]">{label}</span>
      </div>
      <div className="text-lg font-bold text-[var(--color-text)]">{value}</div>
      {sub && <div className="text-[10px] text-[var(--color-muted)] mt-0.5">{sub}</div>}
    </div>
  );
}
