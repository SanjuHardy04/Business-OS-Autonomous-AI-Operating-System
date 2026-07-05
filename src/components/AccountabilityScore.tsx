import * as React from 'react';
import { api } from '../api/client';
import { BarChart3, TrendingUp, TrendingDown, AlertTriangle, Shield, RotateCcw, Sparkles, RefreshCw, Skull, Brain, Waves, Swords, Ghost } from 'lucide-react';

type AccountabilityProfile = import('../../server/accountability/types').AccountabilityProfile;
type ScoreSnapshot = import('../../server/accountability/types').ScoreSnapshot;
type MetricScores = import('../../server/accountability/types').MetricScores;
type ScenarioWarning = import('../../server/accountability/types').ScenarioWarning;

const THRESHOLD_BADGES: Record<string, string> = { elite: '🟢', normal: '🔵', warning: '🟡', reduced: '🟠', locked: '🔴' };
const THRESHOLD_COLORS: Record<string, string> = {
  elite: 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  normal: 'bg-blue-100 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
  warning: 'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  reduced: 'bg-orange-100 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/30',
  locked: 'bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30',
};
const THRESHOLD_LABELS: Record<string, string> = {
  elite: 'Elite', normal: 'Normal', warning: 'Warning', reduced: 'Reduced', locked: 'Locked',
};

const METRIC_NAMES: Record<keyof MetricScores, string> = {
  approvalRate: 'Approval Rate',
  correctionRate: 'Correction Rate',
  escalationQuality: 'Escalation Quality',
  costEfficiency: 'Cost Efficiency',
  founderSatisfaction: 'Founder Satisfaction',
  incidentInvolvement: 'Incident Involvement',
};

const METRIC_ICONS: Record<string, string> = {
  approvalRate: '📈',
  correctionRate: '🛠️',
  escalationQuality: '🚦',
  costEfficiency: '💰',
  founderSatisfaction: '⭐',
  incidentInvolvement: '🚨',
};

function timeAgo(ts: string): string {
  const sec = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (sec < 60) return 'just now';
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

function ScoreBadge({ score }: { score: number }) {
  let color = 'text-emerald-600 dark:text-emerald-400';
  let bg = 'bg-emerald-100 dark:bg-emerald-950/30';
  if (score >= 9) { color = 'text-emerald-600 dark:text-emerald-400'; bg = 'bg-emerald-100 dark:bg-emerald-950/30'; }
  else if (score >= 7) { color = 'text-blue-600 dark:text-blue-400'; bg = 'bg-blue-100 dark:bg-blue-950/30'; }
  else if (score >= 6) { color = 'text-amber-600 dark:text-amber-400'; bg = 'bg-amber-100 dark:bg-amber-950/30'; }
  else if (score >= 4) { color = 'text-orange-600 dark:text-orange-400'; bg = 'bg-orange-100 dark:bg-orange-950/30'; }
  else { color = 'text-red-600 dark:text-red-400'; bg = 'bg-red-100 dark:bg-red-950/30'; }
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-sm font-semibold ${color} ${bg}`}>
      {score.toFixed(1)}
    </span>
  );
}

function MiniSparkline({ history }: { history: ScoreSnapshot[] }) {
  if (history.length < 2) return null;
  const scores = history.slice(-10).map(s => s.finalScore);
  const max = Math.max(...scores, 10);
  const min = Math.min(...scores, 0);
  const range = max - min || 1;
  const points = scores.map((s, i) => {
    const x = (i / (scores.length - 1)) * 100;
    const y = 100 - ((s - min) / range) * 80;
    return `${x},${y}`;
  }).join(' ');
  return (
    <svg className="size-16" viewBox="0 0 100 100" preserveAspectRatio="none">
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
        className="text-[var(--color-primary)] opacity-60"
      />
    </svg>
  );
}

export function AccountabilityScore() {
  const [profiles, setProfiles] = React.useState<AccountabilityProfile[]>([]);
  const [summary, setSummary] = React.useState<Record<string, unknown>>({});
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [tab, setTab] = React.useState<'overview' | 'agents' | 'config'>('overview');
  const [filterThreshold, setFilterThreshold] = React.useState<string>('all');

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, s] = await Promise.all([
        api.accountability.list(),
        api.accountability.summary(),
      ]);
      setProfiles(p.profiles || []);
      setSummary(s as Record<string, unknown>);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const selected = selectedId ? profiles.find(p => p.agentId === selectedId) : null;
  const snapshot = selected?.scoreHistory?.[selected.scoreHistory.length - 1];

  const filtered = filterThreshold === 'all'
    ? profiles
    : profiles.filter(p => p.currentThreshold === filterThreshold);

  const stats = summary as Record<string, unknown>;
  const byThreshold = (stats.byThreshold || {}) as Record<string, number>;

  if (loading) {
    return (
      <div className="space-y-4 p-6 animate-pulse">
        <div className="h-6 w-48 bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded" />
        <div className="grid grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map(i => <div key={i} className="h-20 bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-xl" />)}
        </div>
        <div className="h-64 bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-950/20 p-4 text-sm text-red-700 dark:text-red-300">
          <AlertTriangle className="inline size-4 mr-1.5 -mt-0.5" />
          {error}
          <button onClick={loadAll} className="ml-2 underline hover:no-underline">Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <BarChart3 className="size-5 text-indigo-500" />
          <h1 className="text-lg font-semibold text-[var(--color-text)]">AI Accountability Score</h1>
          <span className="text-[10px] text-[var(--color-muted)] bg-[var(--color-surface-secondary)] dark:bg-[#141210] px-2 py-0.5 rounded-full">
            {stats.total as number || 0} agents
          </span>
        </div>
        <div className="flex items-center gap-2">
          {stats.averageScore !== undefined && (
            <div className="flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
              Fleet avg: <ScoreBadge score={stats.averageScore as number} />
            </div>
          )}
          <button onClick={loadAll} className="p-1.5 rounded-lg hover:bg-[var(--color-surface-secondary)] dark:hover:bg-[#141210] transition-colors" title="Refresh">
            <RefreshCw className="size-3.5 text-[var(--color-muted)]" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-5 gap-3">
        {['elite', 'normal', 'warning', 'reduced', 'locked'].map(t => (
          <div key={t} className={`rounded-xl border p-3 ${THRESHOLD_COLORS[t]} border-current`}>
            <div className="flex items-center gap-1.5 text-xs font-medium">
              <span>{THRESHOLD_BADGES[t]}</span>
              {THRESHOLD_LABELS[t]}
            </div>
            <p className="text-lg font-bold mt-1">{byThreshold[t] || 0}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-2 border-b border-[var(--color-border)]">
        {(['overview', 'agents', 'config'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors ${
              tab === t
                ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-[var(--color-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            {t === 'overview' ? 'Fleet Overview' : t === 'agents' ? 'Agent Scores' : 'Configuration'}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-3">
            <h3 className="text-xs font-medium text-[var(--color-muted)] uppercase tracking-wider">🏆 Top Agents</h3>
            {(stats.topAgents as Array<{ agentId: string; agentName: string; score: number }>)?.map(a => (
              <div key={a.agentId} className="flex items-center justify-between text-xs p-2 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
                <span className="text-[var(--color-text)] truncate max-w-[200px]">{a.agentName}</span>
                <ScoreBadge score={a.score} />
              </div>
            ))}
          </div>
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-3">
            <h3 className="text-xs font-medium text-[var(--color-muted)] uppercase tracking-wider">⚠️ Needs Attention</h3>
            {(stats.bottomAgents as Array<{ agentId: string; agentName: string; score: number }>)?.map(a => (
              <div key={a.agentId} className="flex items-center justify-between text-xs p-2 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
                <span className="text-[var(--color-text)] truncate max-w-[200px]">{a.agentName}</span>
                <ScoreBadge score={a.score} />
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'agents' && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          <div className="lg:col-span-1 space-y-1.5">
            <div className="flex flex-wrap gap-1 mb-2">
              {['all', 'elite', 'normal', 'warning', 'reduced', 'locked'].map(f => (
                <button
                  key={f}
                  onClick={() => setFilterThreshold(f)}
                  className={`px-2 py-1 text-[10px] rounded-full border transition-colors ${
                    filterThreshold === f
                      ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/20 text-indigo-600 dark:text-indigo-400'
                      : 'border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {f === 'all' ? 'All' : `${THRESHOLD_BADGES[f]} ${THRESHOLD_LABELS[f]}`}
                </button>
              ))}
            </div>
            <div className="space-y-0.5 max-h-[60vh] overflow-y-auto">
              {filtered.map(p => (
                <button
                  key={p.agentId}
                  onClick={() => setSelectedId(p.agentId)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors ${
                    selectedId === p.agentId
                      ? 'bg-indigo-50 dark:bg-indigo-950/20 text-indigo-600 dark:text-indigo-400'
                      : 'hover:bg-[var(--color-surface-secondary)] dark:hover:bg-[#141210] text-[var(--color-text)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate">{p.agentName}</span>
                    <ScoreBadge score={p.currentScore} />
                  </div>
                  <div className="text-[9px] text-[var(--color-muted)] mt-0.5">
                    {THRESHOLD_BADGES[p.currentThreshold]}{' '}
                    {THRESHOLD_LABELS[p.currentThreshold]}
                    {' · '}
                    {p.scoreHistory.length > 0 ? `${p.scoreHistory.length} snapshots` : 'No data'}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-3">
            {!selected && (
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center">
                <BarChart3 className="size-8 mx-auto text-[var(--color-muted)] mb-2" />
                <p className="text-sm text-[var(--color-muted)]">Select an agent to view detailed scores</p>
              </div>
            )}
            {selected && snapshot && (
              <div className="space-y-3">
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--color-text)]">{selected.agentName}</h3>
                      <p className="text-[10px] text-[var(--color-muted)]">
                        {THRESHOLD_BADGES[selected.currentThreshold]}{' '}
                        {THRESHOLD_LABELS[selected.currentThreshold]}
                        {' · '}Last: {timeAgo(selected.lastCalculationTime)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <MiniSparkline history={selected.scoreHistory} />
                      <div className="text-right">
                        <div className="text-2xl font-bold text-[var(--color-text)]">{selected.currentScore.toFixed(1)}</div>
                        <div className="text-[10px] text-[var(--color-muted)]">
                          {selected.currentScore >= selected.previousScore ? (
                            <span className="text-emerald-500"><TrendingUp className="inline size-3" /> +{(selected.currentScore - selected.previousScore).toFixed(1)}</span>
                          ) : (
                            <span className="text-rose-500"><TrendingDown className="inline size-3" /> -{(selected.previousScore - selected.currentScore).toFixed(1)}</span>
                          )}
                          {' '}from prev
                        </div>
                      </div>
                    </div>
                  </div>

                  {snapshot.oscillationDetected && (
                    <div className="mb-3 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/30 text-[10px] text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="inline size-3 mr-1 -mt-0.5" />
                      Oscillation detected — score fluctuated significantly. -0.5 penalty applied.
                    </div>
                  )}
                  {snapshot.anomalyDetected && (
                    <div className="mb-3 px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-500/30 text-[10px] text-rose-700 dark:text-rose-300">
                      <AlertTriangle className="inline size-3 mr-1 -mt-0.5" />
                      Anomalous event volume detected — score may be based on unusual activity.
                    </div>
                  )}

                  {snapshot.scoreWarnings && snapshot.scoreWarnings.length > 0 && (
                    <div className="mb-3 space-y-1">
                      {snapshot.scoreWarnings.map((w: ScenarioWarning, i: number) => {
                        const sevColors: Record<string, string> = {
                          info: 'bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-500/30 text-blue-700 dark:text-blue-300',
                          warning: 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300',
                          critical: 'bg-rose-50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300',
                        };
                        const warnIcons: Record<string, React.ReactNode> = {
                          founder_absence: <Brain className="size-3 inline mr-1 -mt-0.5" />,
                          coasting: <Shield className="size-3 inline mr-1 -mt-0.5" />,
                          zombie: <Ghost className="size-3 inline mr-1 -mt-0.5" />,
                          flood: <Waves className="size-3 inline mr-1 -mt-0.5" />,
                          collision: <Swords className="size-3 inline mr-1 -mt-0.5" />,
                          death_spiral: <Skull className="size-3 inline mr-1 -mt-0.5" />,
                        };
                        return (
                          <div key={i} className={`px-3 py-2 rounded-lg border text-[10px] ${sevColors[w.severity] || sevColors.warning}`}>
                            {warnIcons[w.type] || <AlertTriangle className="size-3 inline mr-1 -mt-0.5" />}
                            {w.message}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="space-y-1.5">
                    {Object.entries(snapshot.metrics).map(([key, value]) => {
                      const k = key as keyof MetricScores;
                      const meta = snapshot.metadata[k];
                      const samples = meta?.samples || 0;
                      const weight = meta?.weight || 0;
                      const barWidth = Math.max(4, (value / 10) * 100);
                      return (
                        <div key={key} className="space-y-0.5">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="text-[var(--color-text)]">
                              {METRIC_ICONS[k] || ''} {METRIC_NAMES[k]}
                            </span>
                            <span className="text-[var(--color-muted)]">
                              {value.toFixed(1)}/10 · {(weight * 100).toFixed(0)}% wt · {samples} samples
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[var(--color-surface-secondary)] dark:bg-[#141210] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{
                                width: `${barWidth}%`,
                                backgroundColor: value >= 7 ? 'var(--color-emerald-500, #10b981)' :
                                  value >= 4 ? 'var(--color-amber-500, #f59e0b)' :
                                  'var(--color-rose-500, #f43f5e)',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-3 pt-3 border-t border-[var(--color-border)] grid grid-cols-3 gap-3 text-[10px]">
                    <div>
                      <span className="text-[var(--color-muted)]">Raw score</span>
                      <p className="font-mono text-[var(--color-text)]">{snapshot.rawScore.toFixed(2)}</p>
                    </div>
                    <div>
                      <span className="text-[var(--color-muted)]">Confidence modifier</span>
                      <p className="font-mono text-[var(--color-text)]">{(snapshot.confidenceModifier * 100).toFixed(0)}%</p>
                    </div>
                    <div>
                      <span className="text-[var(--color-muted)]">Status</span>
                      <p className={`font-medium ${THRESHOLD_COLORS[snapshot.thresholdStatus]}`}>
                        {THRESHOLD_BADGES[snapshot.thresholdStatus]} {THRESHOLD_LABELS[snapshot.thresholdStatus]}
                      </p>
                    </div>
                  </div>
                </div>

                {selected.scoreHistory.length > 1 && (
                  <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                    <h3 className="text-xs font-medium text-[var(--color-muted)] uppercase tracking-wider mb-3">📊 Score History (last 10)</h3>
                    <div className="space-y-1">
                      {selected.scoreHistory.slice(-10).reverse().map((s, i) => (
                        <div key={i} className="flex items-center justify-between text-[10px] p-1.5 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
                          <span className="text-[var(--color-muted)]">{timeAgo(s.timestamp)}</span>
                          <ScoreBadge score={s.finalScore} />
                          <span className="text-[var(--color-muted)]">{THRESHOLD_BADGES[s.thresholdStatus]}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {selected && !snapshot && (
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-8 text-center">
                <Sparkles className="size-8 mx-auto text-[var(--color-muted)] mb-2" />
                <p className="text-sm text-[var(--color-muted)]">No score data yet. Scores will appear after the first calculation cycle.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'config' && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-3">
          <h3 className="text-xs font-medium text-[var(--color-muted)] uppercase tracking-wider">⚙️ Configuration</h3>
          <p className="text-[10px] text-[var(--color-muted)]">
            Thresholds and weights can be configured via the API at <code className="px-1 py-0.5 rounded bg-[var(--color-surface-secondary)] dark:bg-[#141210]">/api/accountability/config</code>.
            Current fleet stats are shown in the Overview tab.
          </p>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-[10px]">
            <div className="p-2 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
              <span className="text-[var(--color-muted)]">Elite threshold</span>
              <p className="font-mono text-[var(--color-text)]">≥ 9.0</p>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
              <span className="text-[var(--color-muted)]">Normal threshold</span>
              <p className="font-mono text-[var(--color-text)]">≥ 7.0</p>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
              <span className="text-[var(--color-muted)]">Warning threshold</span>
              <p className="font-mono text-[var(--color-text)]">≥ 6.0</p>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
              <span className="text-[var(--color-muted)]">Lock threshold</span>
              <p className="font-mono text-[var(--color-text)]">{"< 4.0"}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-[10px]">
            <div className="p-2 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
              <span className="text-[var(--color-muted)]">Approval Rate</span>
              <p className="font-mono text-[var(--color-text)]">25% weight</p>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
              <span className="text-[var(--color-muted)]">Correction Rate</span>
              <p className="font-mono text-[var(--color-text)]">15% weight</p>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
              <span className="text-[var(--color-muted)]">Escalation Quality</span>
              <p className="font-mono text-[var(--color-text)]">15% weight</p>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
              <span className="text-[var(--color-muted)]">Cost Efficiency</span>
              <p className="font-mono text-[var(--color-text)]">20% weight</p>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
              <span className="text-[var(--color-muted)]">Founder Satisfaction</span>
              <p className="font-mono text-[var(--color-text)]">15% weight</p>
            </div>
            <div className="p-2 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
              <span className="text-[var(--color-muted)]">Incident Involvement</span>
              <p className="font-mono text-[var(--color-text)]">10% weight</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
