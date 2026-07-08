import * as React from 'react';
import { api } from '../api/client';
import {
  Microscope, Play, RefreshCw, AlertTriangle, CheckCircle, XCircle,
  Clock, TrendingUp, TrendingDown, Activity, Zap, DollarSign, Brain,
  Shield, Settings, Cpu, FileText, ListOrdered, Gauge, Search,
  Filter, Loader2, ChevronDown, ChevronUp, ArrowUpDown,
} from 'lucide-react';

type ModelScore = import('../../server/ai/lab/types').ModelScore;
type Recommendation = import('../../server/ai/lab/types').Recommendation;
type DriftReport = import('../../server/ai/lab/types').DriftReport;
type BenchmarkRun = import('../../server/ai/lab/types').BenchmarkRun;
type LabConfig = import('../../server/ai/lab/types').LabConfig;

const TASK_TYPE_LABELS: Record<string, string> = {
  micro: 'Micro', tiny: 'Tiny', brief: 'Brief', normal: 'Normal', long: 'Long', complex: 'Complex',
};

const SEVERITY_COLORS: Record<string, string> = {
  info: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-500/30',
  warning: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-500/30',
  critical: 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-500/30',
};

const REC_TYPE_ICONS: Record<string, React.ReactNode> = {
  promote: <TrendingUp className="size-4 text-emerald-500" />,
  demote: <TrendingDown className="size-4 text-red-500" />,
  swap: <RefreshCw className="size-4 text-blue-500" />,
  deprecate: <XCircle className="size-4 text-gray-500" />,
  investigate: <Search className="size-4 text-amber-500" />,
};

export function ModelLab() {
  const [scores, setScores] = React.useState<ModelScore[]>([]);
  const [recs, setRecs] = React.useState<Recommendation[]>([]);
  const [drift, setDrift] = React.useState<DriftReport[]>([]);
  const [runs, setRuns] = React.useState<BenchmarkRun[]>([]);
  const [config, setConfig] = React.useState<LabConfig | null>(null);
  const [summary, setSummary] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [running, setRunning] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [taskFilter, setTaskFilter] = React.useState<string>('');
  const [showConfig, setShowConfig] = React.useState(false);
  const [actionMsg, setActionMsg] = React.useState<string | null>(null);

  const showAction = (msg: string) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(null), 3000);
  };

  const loadData = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [sumRes, scoreRes, recRes, driftRes, runRes, configRes] = await Promise.all([
        api.modelLab.summary(),
        api.modelLab.latestScores(),
        api.modelLab.pendingRecs(),
        api.modelLab.recentDrift(24),
        api.modelLab.runs(10),
        api.modelLab.config(),
      ]);
      setSummary(sumRes);
      setScores(scoreRes.scores);
      setRecs(recRes.recommendations);
      setDrift(driftRes.reports);
      setRuns(runRes.runs);
      setConfig(configRes);
      setRunning(sumRes.running);
    } catch (err: any) {
      setError(err?.message || 'Failed to load lab data');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { loadData(); }, [loadData]);

  const handleRunBenchmark = async () => {
    try {
      setRunning(true);
      setActionMsg('Benchmark started...');
      await api.modelLab.runAsync();
      showAction('Benchmark running in background');
      setTimeout(() => loadData(), 2000);
    } catch (err: any) {
      showAction(`Error: ${err?.message}`);
      setRunning(false);
    }
  };

  const handleRefresh = () => {
    loadData();
    showAction('Data refreshed');
  };

  const handleApproveRec = async (id: string) => {
    try {
      await api.modelLab.approveRec(id);
      showAction('Recommendation approved');
      loadData();
    } catch (err: any) {
      showAction(`Error: ${err?.message}`);
    }
  };

  const handleRejectRec = async (id: string) => {
    try {
      await api.modelLab.rejectRec(id);
      showAction('Recommendation rejected');
      loadData();
    } catch (err: any) {
      showAction(`Error: ${err?.message}`);
    }
  };

  const handleGenRecs = async () => {
    try {
      await api.modelLab.generateRecs();
      showAction('Recommendations generated');
      loadData();
    } catch (err: any) {
      showAction(`Error: ${err?.message}`);
    }
  };

  const handleSeedPrompts = async () => {
    try {
      const res = await api.modelLab.seedPrompts();
      showAction(res.message);
      loadData();
    } catch (err: any) {
      showAction(`Error: ${err?.message}`);
    }
  };

  const handleUpdateConfig = async (updates: Partial<LabConfig>) => {
    try {
      await api.modelLab.updateConfig(updates);
      showAction('Config updated');
      loadData();
    } catch (err: any) {
      showAction(`Error: ${err?.message}`);
    }
  };

  const leaderboard: ModelScore[] = [...scores]
    .filter(s => !taskFilter || s.taskType === taskFilter)
    .sort((a, b) => b.totalScore - a.totalScore)
    .slice(0, 20);

  const topModel = leaderboard.length > 0 ? leaderboard[0] : null;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="size-8 text-[var(--color-accent)] animate-spin" />
      </div>
    );
  }

  if (error && scores.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <AlertTriangle className="size-8 text-amber-500" />
        <p className="text-[var(--color-text-secondary)] text-sm">{error}</p>
        <button onClick={loadData} className="text-xs text-[var(--color-accent)] hover:underline">Retry</button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-16 select-none fade-in">
      {actionMsg && (
        <div className="fixed top-4 right-4 z-50 bg-[var(--color-surface-solid)] border border-[var(--color-border)] rounded-lg px-4 py-2 text-sm shadow-lg animate-fadeIn">
          {actionMsg}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Microscope className="size-5 text-[var(--color-accent)]" />
            <h1 className="text-lg font-semibold text-[var(--color-text)]">Model Evaluation Lab</h1>
          </div>
          <p className="text-xs text-[var(--color-text-secondary)] mt-1">
            Autonomous benchmarking — tests all AI models on accuracy, speed, cost, reliability, reasoning, hallucination rate & drift
          </p>
        </div>
        <div className="flex items-center gap-2">
          {running && (
            <span className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
              <Loader2 className="size-3.5 animate-spin" /> Running...
            </span>
          )}
          <button onClick={handleRunBenchmark} disabled={running}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--color-accent)] text-white hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed">
            <Play className="size-3.5" /> Run Benchmark
          </button>
          <button onClick={handleRefresh}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-secondary)]">
            <RefreshCw className="size-3.5" /> Refresh
          </button>
          <button onClick={() => setShowConfig(!showConfig)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-secondary)]">
            <Settings className="size-3.5" /> Config
          </button>
        </div>
      </div>

      {/* Config Panel */}
      {showConfig && config && (
        <div className="solid-card p-4 space-y-3">
          <h3 className="text-xs font-semibold text-[var(--color-text)] flex items-center gap-1.5">
            <Settings className="size-3.5" /> Configuration
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="text-[10px] font-medium text-[var(--color-muted)] block mb-1">Enabled</label>
              <button onClick={() => handleUpdateConfig({ enabled: !config.enabled })}
                className={`px-2 py-1 text-xs rounded-lg border ${config.enabled ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300' : 'bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-500'}`}>
                {config.enabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
            <div>
              <label className="text-[10px] font-medium text-[var(--color-muted)] block mb-1">Eval Interval</label>
              <select value={config.evalIntervalMs} onChange={e => handleUpdateConfig({ evalIntervalMs: parseInt(e.target.value) })}
                className="w-full text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-[var(--color-text)]">
                <option value={3600000}>1 hour</option>
                <option value={21600000}>6 hours</option>
                <option value={43200000}>12 hours</option>
                <option value={86400000}>24 hours</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] font-medium text-[var(--color-muted)] block mb-1">Drift Threshold</label>
              <input type="number" value={config.driftThreshold} onChange={e => handleUpdateConfig({ driftThreshold: parseInt(e.target.value) })}
                className="w-full text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-[var(--color-text)]" min={1} max={100} />
            </div>
            <div>
              <label className="text-[10px] font-medium text-[var(--color-muted)] block mb-1">Prompts Per Task</label>
              <input type="number" value={config.promptsPerTask} onChange={e => handleUpdateConfig({ promptsPerTask: parseInt(e.target.value) })}
                className="w-full text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-[var(--color-text)]" min={10} max={500} />
            </div>
          </div>
          <div className="flex items-center gap-4 text-[10px] text-[var(--color-muted)]">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={config.autoDemoteEnabled} onChange={e => handleUpdateConfig({ autoDemoteEnabled: e.target.checked })}
                className="rounded border-[var(--color-border)]" />
              Auto-demote
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={config.autoRestoreEnabled} onChange={e => handleUpdateConfig({ autoRestoreEnabled: e.target.checked })}
                className="rounded border-[var(--color-border)]" />
              Auto-restore
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={config.emergencyFreezeEnabled} onChange={e => handleUpdateConfig({ emergencyFreezeEnabled: e.target.checked })}
                className="rounded border-[var(--color-border)]" />
              Emergency freeze
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={config.costPriorityEval} onChange={e => handleUpdateConfig({ costPriorityEval: e.target.checked })}
                className="rounded border-[var(--color-border)]" />
              Cost priority eval
            </label>
          </div>
          <div className="text-[10px] text-[var(--color-muted)] flex items-center gap-2 pt-1 border-t border-[var(--color-border)]">
            <span>Created: {config.createdAt ? new Date(config.createdAt).toLocaleString() : '—'}</span>
            <span>Updated: {config.updatedAt ? new Date(config.updatedAt).toLocaleString() : '—'}</span>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="solid-card p-3">
          <div className="text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">Models</div>
          <p className="text-lg font-semibold text-[var(--color-text)]">{summary?.modelsTracked || 0}</p>
        </div>
        <div className="solid-card p-3">
          <div className="text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">Prompts</div>
          <p className="text-lg font-semibold text-[var(--color-text)]">{summary?.promptsCount || 0}</p>
        </div>
        <div className="solid-card p-3">
          <div className="text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">Scores</div>
          <p className="text-lg font-semibold text-[var(--color-text)]">{summary?.scoresCount || 0}</p>
        </div>
        <div className="solid-card p-3">
          <div className="text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">Pending Recs</div>
          <p className={`text-lg font-semibold ${summary?.recommendationsPending > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-[var(--color-text)]'}`}>
            {summary?.recommendationsPending || 0}
          </p>
        </div>
        <div className="solid-card p-3">
          <div className="text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">Drift (24h)</div>
          <p className={`text-lg font-semibold ${summary?.driftCritical24h > 0 ? 'text-red-600 dark:text-red-400' : 'text-[var(--color-text)]'}`}>
            {summary?.drift24hCount || 0}
          </p>
        </div>
        <div className="solid-card p-3">
          <div className="text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">Runs</div>
          <p className="text-lg font-semibold text-[var(--color-text)]">{runs.length}</p>
        </div>
      </div>

      {/* Top Model Highlight */}
      {topModel && (
        <div className="solid-card p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="size-5 text-emerald-500" />
              <div>
                <span className="text-xs text-[var(--color-muted)]">Top Model Overall</span>
                <p className="text-sm font-semibold text-[var(--color-text)]">{topModel.model}</p>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <span className="text-[10px] text-[var(--color-muted)] block">Total Score</span>
                <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{topModel.totalScore.toFixed(1)}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-[var(--color-muted)] block">Task Type</span>
                <span className="text-xs text-[var(--color-text)]">{TASK_TYPE_LABELS[topModel.taskType] || topModel.taskType}</span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-[var(--color-muted)] block">Provider</span>
                <span className="text-xs text-[var(--color-text)]">{topModel.provider}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Grid: Leaderboard + Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Leaderboard */}
        <div className="lg:col-span-2 solid-card">
          <div className="flex items-center justify-between px-4 pt-4 pb-2 border-b border-[var(--color-border)]">
            <h3 className="text-xs font-semibold text-[var(--color-text)] flex items-center gap-1.5">
              <ListOrdered className="size-3.5" /> Leaderboard
            </h3>
            <div className="flex items-center gap-2">
              <select value={taskFilter} onChange={e => setTaskFilter(e.target.value)}
                className="text-[10px] rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-[var(--color-text-secondary)]">
                <option value="">All Task Types</option>
                {Object.entries(TASK_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              <Filter className="size-3 text-[var(--color-muted)]" />
            </div>
          </div>
          {leaderboard.length === 0 ? (
            <div className="p-8 text-center">
              <Gauge className="size-8 text-[var(--color-muted)] mx-auto mb-2" />
              <p className="text-xs text-[var(--color-text-secondary)]">No benchmark data yet — run a benchmark to see results</p>
              <button onClick={handleRunBenchmark} disabled={running}
                className="mt-3 px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--color-accent)] text-white hover:opacity-90 disabled:opacity-50">
                Run Benchmark
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)]">
              {leaderboard.map((s, i) => (
                <div key={`${s.model}-${s.taskType}`} className="flex items-center justify-between px-4 py-2.5 hover:bg-[var(--color-surface-secondary)] transition-colors">
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-mono font-bold w-5 text-right ${i === 0 ? 'text-amber-500' : i === 1 ? 'text-gray-400' : i === 2 ? 'text-amber-700 dark:text-amber-300' : 'text-[var(--color-muted)]'}`}>
                      #{i + 1}
                    </span>
                    <div>
                      <p className="text-xs font-medium text-[var(--color-text)]">{s.model}</p>
                      <p className="text-[10px] text-[var(--color-muted)]">{s.provider} · {TASK_TYPE_LABELS[s.taskType] || s.taskType}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-xs font-mono font-bold ${s.totalScore >= 90 ? 'text-emerald-600 dark:text-emerald-400' : s.totalScore >= 75 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}`}>
                      {s.totalScore.toFixed(1)}
                    </span>
                    <div className="flex gap-1">
                      {s.metrics?.slice(0, 4).map(m => (
                        <span key={m.name} title={`${m.name}: ${m.value.toFixed(1)}`}
                          className={`size-1.5 rounded-full ${m.value >= 85 ? 'bg-emerald-500' : m.value >= 70 ? 'bg-amber-500' : 'bg-red-500'}`} />
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recommendations */}
        <div className="solid-card">
          <div className="flex items-center justify-between px-4 pt-4 pb-2 border-b border-[var(--color-border)]">
            <h3 className="text-xs font-semibold text-[var(--color-text)] flex items-center gap-1.5">
              <Zap className="size-3.5" /> Recommendations
            </h3>
            <button onClick={handleGenRecs}
              className="text-[10px] font-medium text-[var(--color-accent)] hover:underline flex items-center gap-1">
              <RefreshCw className="size-3" /> Generate
            </button>
          </div>
          {recs.length === 0 ? (
            <div className="p-6 text-center">
              <CheckCircle className="size-6 text-emerald-500 mx-auto mb-2" />
              <p className="text-xs text-[var(--color-text-secondary)]">No pending recommendations</p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)] max-h-96 overflow-y-auto">
              {recs.map(rec => (
                <div key={rec.id} className="p-3 space-y-2 hover:bg-[var(--color-surface-secondary)] transition-colors">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      {REC_TYPE_ICONS[rec.type] || <Zap className="size-4 text-gray-400" />}
                      <span className="text-xs font-medium text-[var(--color-text)] capitalize">{rec.type}</span>
                    </div>
                    <span className="text-[10px] text-[var(--color-muted)]">{new Date(rec.timestamp).toLocaleString()}</span>
                  </div>
                  <p className="text-[10px] text-[var(--color-text-secondary)]">{rec.model}{rec.taskType ? ` / ${TASK_TYPE_LABELS[rec.taskType] || rec.taskType}` : ''}</p>
                  <p className="text-[10px] text-[var(--color-muted)] line-clamp-2">{rec.rationale}</p>
                  {rec.status === 'pending' && (
                    <div className="flex items-center gap-2 pt-1">
                      <button onClick={() => handleApproveRec(rec.id)}
                        className="flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded-md bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/40">
                        <CheckCircle className="size-3" /> Approve
                      </button>
                      <button onClick={() => handleRejectRec(rec.id)}
                        className="flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded-md bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/40">
                        <XCircle className="size-3" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Drift Alerts + Run History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Drift */}
        <div className="solid-card">
          <div className="flex items-center justify-between px-4 pt-4 pb-2 border-b border-[var(--color-border)]">
            <h3 className="text-xs font-semibold text-[var(--color-text)] flex items-center gap-1.5">
              <Activity className="size-3.5" /> Drift (24h)
            </h3>
            <span className="text-[10px] text-[var(--color-muted)]">{drift.length} events</span>
          </div>
          {drift.length === 0 ? (
            <div className="p-6 text-center">
              <CheckCircle className="size-6 text-emerald-500 mx-auto mb-2" />
              <p className="text-xs text-[var(--color-text-secondary)]">No drift detected in the last 24 hours</p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)] max-h-64 overflow-y-auto">
              {drift.map((d, i) => (
                <div key={i} className="flex items-center justify-between px-4 py-2">
                  <div>
                    <p className="text-xs font-medium text-[var(--color-text)]">{d.model}</p>
                    <p className="text-[10px] text-[var(--color-muted)]">{d.metric}: {d.oldValue.toFixed(1)} → {d.newValue.toFixed(1)} ({d.deltaPct > 0 ? '+' : ''}{d.deltaPct.toFixed(1)}%)</p>
                  </div>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full border ${SEVERITY_COLORS[d.severity] || ''}`}>
                    {d.severity}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Run History */}
        <div className="solid-card">
          <div className="flex items-center justify-between px-4 pt-4 pb-2 border-b border-[var(--color-border)]">
            <h3 className="text-xs font-semibold text-[var(--color-text)] flex items-center gap-1.5">
              <Clock className="size-3.5" /> Run History
            </h3>
            <span className="text-[10px] text-[var(--color-muted)]">Last {runs.length} runs</span>
          </div>
          {runs.length === 0 ? (
            <div className="p-6 text-center">
              <Play className="size-6 text-[var(--color-muted)] mx-auto mb-2" />
              <p className="text-xs text-[var(--color-text-secondary)]">No runs yet</p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border)] max-h-64 overflow-y-auto">
              {runs.map(run => (
                <div key={run.id} className="flex items-center justify-between px-4 py-2.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full border ${
                        run.status === 'completed' ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300' :
                        run.status === 'failed' ? 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300' :
                        'bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-300'
                      }`}>{run.status}</span>
                      <span className="text-[10px] text-[var(--color-muted)]">{new Date(run.startedAt).toLocaleString()}</span>
                    </div>
                    <p className="text-[10px] text-[var(--color-muted)] mt-0.5">
                      {run.modelsTested} models · {run.promptsUsed} prompts{run.durationMs ? ` · ${(run.durationMs / 1000).toFixed(1)}s` : ''}
                    </p>
                  </div>
                  {run.error && (
                    <span className="text-[10px] text-red-500 truncate max-w-[120px]" title={run.error}>
                      {run.error}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* By Task Type Breakdown */}
      {summary?.byTaskType && Object.keys(summary.byTaskType).length > 0 && (
        <div className="solid-card p-4">
          <h3 className="text-xs font-semibold text-[var(--color-text)] mb-3 flex items-center gap-1.5">
            <Brain className="size-3.5" /> By Task Type
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {Object.entries(summary.byTaskType).map(([tt, info]: [string, any]) => (
              <div key={tt} className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-3">
                <p className="text-[10px] font-medium text-[var(--color-muted)] uppercase">{TASK_TYPE_LABELS[tt] || tt}</p>
                <p className="text-lg font-bold text-[var(--color-text)]">{info.avgScore.toFixed(1)}</p>
                <p className="text-[10px] text-[var(--color-muted)] truncate">Top: {info.topModel}</p>
                <p className="text-[10px] text-[var(--color-muted)]">{info.total} models</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Actions Bar */}
      <div className="flex items-center gap-2 pt-2">
        <button onClick={handleSeedPrompts}
          className="flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-medium rounded-lg border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-secondary)]">
          <FileText className="size-3" /> Seed Prompts
        </button>
        <button onClick={handleGenRecs}
          className="flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-medium rounded-lg border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-secondary)]">
          <Zap className="size-3" /> Generate Recommendations
        </button>
        <span className="text-[10px] text-[var(--color-muted)] ml-auto">
          {config?.enabled ? 'Lab is active — scheduled every ' + (config?.evalIntervalMs / 3600000).toFixed(0) + 'h' : 'Lab is disabled'}
        </span>
      </div>
    </div>
  );
}
