import * as React from 'react';
import {
  CheckSquare, Check, X, ShieldAlert, Cpu, AlertTriangle,
  Search, Info, RefreshCw, BarChart3, CornerDownRight, Zap,
  Clock, DollarSign, TrendingUp, Activity, Undo2, BookOpen,
  Filter, ChevronDown, ChevronUp, History, Layers, Target,
  AlertCircle, Loader2, Timer, Ban, ArrowLeft, Shield,
  Sparkles, Eye, EyeOff,
} from 'lucide-react';
import { api } from '../api/client';
import type { ApprovalRequest } from '../../server/approval/types';
import type { EngineResult } from '../../server/approval/engine';

type ViewMode = 'queue' | 'history' | 'stats' | 'training';

export function ApprovalSystem() {
  const [mode, setMode] = React.useState<ViewMode>('queue');
  const [queue, setQueue] = React.useState<ApprovalRequest[]>([]);
  const [history, setHistory] = React.useState<ApprovalRequest[]>([]);
  const [stats, setStats] = React.useState<Record<string, unknown>>({});
  const [training, setTraining] = React.useState<unknown[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [searchTerm, setSearchTerm] = React.useState('');
  const [riskFilter, setRiskFilter] = React.useState<string>('all');
  const [levelFilter, setLevelFilter] = React.useState<string>('all');
  const [undoMsg, setUndoMsg] = React.useState<{ id: string; message: string; expires: number } | null>(null);
  const [actionLoading, setActionLoading] = React.useState<string | null>(null);
  const [founderNote, setFounderNote] = React.useState('');
  const [showNoteInput, setShowNoteInput] = React.useState<string | null>(null);

  const loadQueue = React.useCallback(async () => {
    try {
      setError(null);
      const res = await api.approvalSystem.queue({ risk: riskFilter !== 'all' ? riskFilter : undefined, level: levelFilter !== 'all' ? levelFilter : undefined });
      setQueue(res.approvals);
    } catch (e: any) {
      setError(e?.message || 'Failed to load queue');
    }
  }, [riskFilter, levelFilter]);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      setError(null);
      const [q, h, s, t] = await Promise.all([
        api.approvalSystem.queue({ risk: riskFilter !== 'all' ? riskFilter : undefined }),
        api.approvalSystem.history(30),
        api.approvalSystem.stats(),
        api.approvalSystem.training(20),
      ]);
      setQueue(q.approvals);
      setHistory(h.history);
      setStats(s);
      setTraining(t.examples);
      if (q.approvals.length > 0 && (!selectedId || !q.approvals.some(a => a.id === selectedId))) {
        setSelectedId(q.approvals[0].id);
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [riskFilter, selectedId]);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const handleApprove = async (id: string) => {
    setActionLoading(id);
    try {
      const res = await api.approvalSystem.approve(id, founderNote || undefined);
      if (res.success) {
        setUndoMsg({ id, message: res.message, expires: Date.now() + res.undoWindowMs });
        setShowNoteInput(null);
        setFounderNote('');
        const q = await api.approvalSystem.queue();
        setQueue(q.approvals);
        const h = await api.approvalSystem.history(30);
        setHistory(h.history);
      }
    } catch (e: any) {
      setError(e?.message || 'Approve failed');
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async (id: string) => {
    setActionLoading(id);
    try {
      const res = await api.approvalSystem.reject(id, founderNote || undefined);
      if (res.success) {
        setShowNoteInput(null);
        setFounderNote('');
        const q = await api.approvalSystem.queue();
        setQueue(q.approvals);
        const h = await api.approvalSystem.history(30);
        setHistory(h.history);
      }
    } catch (e: any) {
      setError(e?.message || 'Reject failed');
    } finally {
      setActionLoading(null);
    }
  };

  const handleUndo = async (id: string) => {
    setActionLoading(id);
    try {
      const res = await api.approvalSystem.undo(id);
      if (res.success) {
        setUndoMsg(null);
        const q = await api.approvalSystem.queue();
        setQueue(q.approvals);
        const h = await api.approvalSystem.history(30);
        setHistory(h.history);
        const s = await api.approvalSystem.stats();
        setStats(s);
      } else {
        setError(res.message);
      }
    } catch (e: any) {
      setError(e?.message || 'Undo failed');
    } finally {
      setActionLoading(null);
    }
  };

  const selected = queue.find(a => a.id === selectedId);

  const filteredQueue = React.useMemo(() => {
    return queue.filter(a => {
      if (searchTerm) {
        const s = searchTerm.toLowerCase();
        if (!a.action.toLowerCase().includes(s) && !a.agentName.toLowerCase().includes(s) && !a.department.toLowerCase().includes(s)) return false;
      }
      return true;
    });
  }, [queue, searchTerm]);

  const urgentCount = queue.filter(a => a.riskLevel === 'critical' || a.riskScore >= 80).length;

  const tabs: { id: ViewMode; label: string; icon: React.ElementType }[] = [
    { id: 'queue', label: 'Queue', icon: CheckSquare },
    { id: 'history', label: 'History', icon: History },
    { id: 'stats', label: 'Stats', icon: BarChart3 },
    { id: 'training', label: 'Training', icon: BookOpen },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="size-6 animate-spin text-[var(--color-accent)]" />
      </div>
    );
  }

  return (
    <div className="space-y-6 fade-in pb-16 select-none max-w-full">
      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/20 px-4 py-3 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
          <button onClick={() => setError(null)} className="ml-auto text-rose-500 hover:text-rose-700"><X className="size-3.5" /></button>
        </div>
      )}

      {undoMsg && Date.now() < undoMsg.expires && (
        <div className="rounded-xl border border-teal-200 dark:border-teal-500/30 bg-teal-50/80 dark:bg-teal-950/20 px-4 py-3 text-xs text-teal-800 dark:text-teal-200 flex items-center gap-2">
          <Undo2 className="size-4 shrink-0" />
          <span className="flex-1">{undoMsg.message}</span>
          <span className="text-[10px] text-teal-500 font-mono">{Math.max(0, Math.round((undoMsg.expires - Date.now()) / 1000))}s</span>
          <button
            onClick={() => handleUndo(undoMsg.id)}
            disabled={actionLoading === undoMsg.id}
            className="font-bold text-teal-700 dark:text-teal-300 hover:underline disabled:opacity-50"
          >
            {actionLoading === undoMsg.id ? 'Undoing...' : 'Undo'}
          </button>
        </div>
      )}

      <div className="flex items-center justify-between">
        <div className="flex gap-1 bg-[var(--color-bg)] p-1 rounded-lg border border-[var(--color-border)]">
          {tabs.map(tab => {
            const TabIcon = tab.icon;
            const isActive = mode === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => { setMode(tab.id); }}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md tracking-wider flex items-center gap-1.5 transition-all ${
                  isActive ? 'bg-[var(--color-accent)] text-white dark:text-[#141210] font-bold' : 'text-[var(--color-muted)] hover:text-[var(--color-text-secondary)]'
                }`}
              >
                <TabIcon className="size-3.5" />
                {tab.label}
                {tab.id === 'queue' && queue.length > 0 && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/25 dark:bg-black/25 font-bold">
                    {queue.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button onClick={loadAll} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-[var(--color-muted)] hover:text-[var(--color-text-secondary)] rounded-lg hover:bg-[var(--color-surface-solid)] transition-all">
          <RefreshCw className="size-3.5" /> Refresh
        </button>
      </div>

      {mode === 'queue' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="solid-card p-4 rounded-xl flex items-center space-x-3.5">
              <div className="p-2.5 rounded-lg bg-[var(--color-accent-bg)] text-[var(--color-accent)]">
                <CheckSquare className="size-5" />
              </div>
              <div>
                <div className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider">Approvals Waiting</div>
                <div className="text-xl font-bold font-mono text-[var(--color-text)]">{queue.length}</div>
              </div>
            </div>
            <div className="solid-card p-4 rounded-xl flex items-center space-x-3.5">
              <div className="p-2.5 rounded-lg bg-[var(--color-danger-bg)] text-[var(--color-danger)] relative">
                <ShieldAlert className="size-5" />
                {urgentCount > 0 && <span className="absolute top-1 right-1 size-2 rounded-full bg-[var(--color-danger)] animate-ping" />}
              </div>
              <div>
                <div className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider">Urgent / Critical</div>
                <div className="text-xl font-bold font-mono text-[var(--color-danger)]">{urgentCount}</div>
              </div>
            </div>
            <div className="solid-card p-4 rounded-xl flex items-center space-x-3.5">
              <div className="p-2.5 rounded-lg bg-[var(--color-warning-bg)] text-[var(--color-warning)]">
                <AlertTriangle className="size-5" />
              </div>
              <div>
                <div className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider">High Risk</div>
                <div className="text-xl font-bold font-mono text-[var(--color-warning)]">{queue.filter(a => a.riskLevel === 'high').length}</div>
              </div>
            </div>
            <div className="solid-card p-4 rounded-xl flex items-center space-x-3.5">
              <div className="p-2.5 rounded-lg bg-[var(--color-accent-bg)] text-[var(--color-accent)]">
                <Cpu className="size-5" />
              </div>
              <div>
                <div className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider">Avg Confidence</div>
                <div className="text-xl font-bold font-mono text-[var(--color-accent)]">
                  {queue.length > 0 ? Math.round(queue.reduce((s, a) => s + a.confidence, 0) / queue.length) : 100}%
                </div>
              </div>
            </div>
          </div>

          <div className="solid-card p-4 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap gap-1.5 bg-[var(--color-bg)] p-1 rounded-lg border border-[var(--color-border)] self-start">
              {['all', 'low', 'medium', 'high', 'critical'].map(r => {
                const count = r === 'all' ? queue.length : queue.filter(a => a.riskLevel === r).length;
                const isActive = riskFilter === r;
                return (
                  <button key={r} onClick={() => setRiskFilter(r)}
                    className={`px-2.5 py-1.5 text-[10px] font-mono font-medium rounded-md tracking-wider flex items-center gap-1 transition-all ${isActive ? 'bg-[var(--color-accent)] text-white dark:text-[#141210] font-bold' : 'text-[var(--color-muted)] hover:text-[var(--color-text-secondary)]'}`}
                  >
                    {r.toUpperCase()} <span className={`text-[9px] px-1 py-0.5 rounded-full font-bold ${isActive ? 'bg-white/25' : 'bg-[var(--color-bg)] text-[var(--color-muted)]'}`}>{count}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex gap-1.5 bg-[var(--color-bg)] p-1 rounded-lg border border-[var(--color-border)] self-start">
              {['all', 'L1', 'L2', 'L3'].map(l => {
                const count = l === 'all' ? queue.length : queue.filter(a => a.level === l).length;
                const isActive = levelFilter === l;
                return (
                  <button key={l} onClick={() => setLevelFilter(l)}
                    className={`px-2.5 py-1.5 text-[10px] font-mono font-medium rounded-md tracking-wider flex items-center gap-1 transition-all ${isActive ? 'bg-[var(--color-accent)] text-white dark:text-[#141210] font-bold' : 'text-[var(--color-muted)] hover:text-[var(--color-text-secondary)]'}`}
                  >
                    {l} <span className={`text-[9px] px-1 py-0.5 rounded-full font-bold ${isActive ? 'bg-white/25' : 'bg-[var(--color-bg)] text-[var(--color-muted)]'}`}>{count}</span>
                  </button>
                );
              })}
            </div>
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 size-4 text-[var(--color-muted)]" />
              <input type="text" placeholder="Search actions, agents, departments..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-solid)] font-mono text-[var(--color-text)] placeholder:text-[var(--color-muted)] focus:outline-none focus:border-[var(--color-accent)]/50" />
            </div>
          </div>

          {queue.length === 0 ? (
            <div className="solid-card p-16 rounded-xl flex flex-col items-center justify-center text-center max-w-3xl mx-auto space-y-4">
              <div className="relative">
                <div className="size-16 rounded-full bg-[var(--color-accent-bg)] flex items-center justify-center text-[var(--color-accent)]">
                  <CheckSquare className="size-8" />
                </div>
                <span className="absolute top-0 right-0 size-4 rounded-full bg-[var(--color-accent)] border-4 border-[var(--color-surface-solid)]" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-heading font-black text-[var(--color-accent)] uppercase tracking-wider">All Decisions Made</h3>
                <p className="text-xs text-[var(--color-text-secondary)] max-w-md font-mono leading-relaxed">
                  The approval queue is empty. All 38 agents are operating within their allowed autonomy levels.
                </p>
              </div>
            </div>
          ) : filteredQueue.length === 0 ? (
            <div className="solid-card p-12 rounded-xl flex flex-col items-center justify-center text-center">
              <Info className="size-8 text-[var(--color-warning)] mb-2" />
              <p className="text-xs font-mono text-[var(--color-text-secondary)]">No approvals match your filters.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
              <div className="lg:col-span-3 space-y-3 max-h-[660px] overflow-y-auto pr-2 scrollbar-thin">
                <div className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-widest pl-1 mb-1 flex items-center gap-2">
                  <span>Queue — {filteredQueue.length} items</span>
                  <span className="h-px bg-[var(--color-border)] flex-1" />
                  <span className="text-[9px]">j/k navigate · a/r approve/reject</span>
                </div>
                {filteredQueue.map((appr) => {
                  const isSelected = selectedId === appr.id;
                  const riskColors: Record<string, string> = {
                    critical: 'text-[var(--color-danger)] border-[var(--color-danger)] bg-[var(--color-danger-bg)]',
                    high: 'text-[var(--color-warning)] border-[var(--color-warning)] bg-[var(--color-warning-bg)]',
                    medium: 'text-[var(--color-accent)] border-[var(--color-accent)] bg-[var(--color-accent-bg)]',
                    low: 'text-[var(--color-muted)] border-[var(--color-muted)] bg-[var(--color-bg)]',
                  };
                  const levelColors: Record<string, string> = {
                    L1: 'text-teal-600 border-teal-300 bg-teal-50 dark:text-teal-400 dark:border-teal-500/30 dark:bg-teal-950/20',
                    L2: 'text-amber-600 border-amber-300 bg-amber-50 dark:text-amber-400 dark:border-amber-500/30 dark:bg-amber-950/20',
                    L3: 'text-rose-600 border-rose-300 bg-rose-50 dark:text-rose-400 dark:border-rose-500/30 dark:bg-rose-950/20',
                  };
                  return (
                    <div key={appr.id} onClick={() => setSelectedId(appr.id)}
                      className={`solid-card p-4 rounded-xl border transition-all cursor-pointer text-left relative ${isSelected ? 'border-[var(--color-accent)]/60 scale-[1.01]' : 'border-[var(--color-border)] hover:border-[var(--color-accent)]/30'}`}>
                      {isSelected && <div className="absolute left-0 top-3 bottom-3 w-1 bg-[var(--color-accent)] rounded-r" />}
                      <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                        <span className="bg-[var(--color-accent-bg)] text-[var(--color-accent)] text-[9px] font-mono font-bold px-2 py-0.5 rounded tracking-widest uppercase">{appr.department}</span>
                        <div className="flex gap-1.5">
                          <span className={`text-[9px] font-mono px-2 py-0.5 rounded border tracking-widest font-bold ${riskColors[appr.riskLevel] || riskColors.medium}`}>
                            {appr.riskLevel.toUpperCase()}
                          </span>
                          <span className={`text-[9px] font-mono px-2 py-0.5 rounded border tracking-widest font-bold ${levelColors[appr.level] || levelColors.L1}`}>
                            {appr.level}
                          </span>
                        </div>
                      </div>
                      <h3 className="font-heading font-black text-sm text-[var(--color-text)] uppercase tracking-wide leading-tight">{appr.action}</h3>
                      <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed mt-1 mb-3.5 line-clamp-2">{appr.description}</p>
                      <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-2.5 text-[10px] font-mono text-[var(--color-text-secondary)]">
                        <div className="flex items-center gap-1.5">
                          <DollarSign className="size-3 text-[var(--color-muted)]" />
                          <span className="text-[var(--color-text)] font-bold">${appr.estimatedCost.toFixed(2)}</span>
                        </div>
                        {appr.recommendation && (
                          <div className="flex items-center gap-1.5">
                            <Sparkles className="size-3 text-[var(--color-accent)]" />
                            <span className="text-[var(--color-accent)] font-bold capitalize">{appr.recommendation}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-1.5">
                          <Target className="size-3 text-[var(--color-muted)]" />
                          <span className="text-[var(--color-accent)] font-bold">{appr.confidence}%</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="lg:col-span-2 space-y-4">
                <div className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-widest pl-1 mb-1 flex items-center gap-2">
                  <span>Decision Details</span>
                  <span className="h-px bg-[var(--color-border)] flex-1" />
                </div>
                {selected ? (
                  <div className="solid-card rounded-xl border border-[var(--color-accent)]/25 overflow-hidden flex flex-col justify-between">
                    <div className="p-5 border-b border-[var(--color-border)] bg-[var(--color-bg)]">
                      <div className="flex items-center justify-between mb-3 flex-wrap gap-1">
                        <span className="text-[10px] font-mono font-bold text-[var(--color-accent)] tracking-widest uppercase">{selected.department}</span>
                        <span className="text-[9px] font-mono text-[var(--color-muted)] uppercase">ID: #{selected.id.slice(0, 12)}</span>
                      </div>
                      <h3 className="text-base font-heading font-black text-[var(--color-text)] uppercase tracking-wide leading-snug">{selected.action}</h3>
                      <p className="text-xs text-[var(--color-text-secondary)] mt-2 leading-relaxed">{selected.description}</p>
                    </div>
                    <div className="p-5 space-y-4 text-xs overflow-y-auto max-h-[500px] scrollbar-thin">
                      <div className="grid grid-cols-2 gap-3 pb-2">
                        <div className="bg-[var(--color-bg)] border border-[var(--color-border)] p-2.5 rounded-lg font-mono">
                          <span className="block text-[9px] text-[var(--color-muted)] uppercase">Risk Score</span>
                          <span className={`text-sm font-bold mt-1 block ${selected.riskScore >= 80 ? 'text-[var(--color-danger)]' : selected.riskScore >= 50 ? 'text-[var(--color-warning)]' : 'text-[var(--color-accent)]'}`}>
                            {selected.riskScore}/100
                          </span>
                        </div>
                        <div className="bg-[var(--color-bg)] border border-[var(--color-border)] p-2.5 rounded-lg font-mono">
                          <span className="block text-[9px] text-[var(--color-muted)] uppercase">Confidence</span>
                          <span className="text-sm font-bold text-[var(--color-accent)] mt-1 block">{selected.confidence}%</span>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-[var(--color-bg)] border border-[var(--color-border)] p-2.5 rounded-lg font-mono">
                          <span className="block text-[9px] text-[var(--color-muted)] uppercase">Cost Impact</span>
                          <span className="text-sm font-bold text-[var(--color-text)] mt-1 block">${selected.estimatedCost.toFixed(2)}</span>
                        </div>
                        <div className="bg-[var(--color-bg)] border border-[var(--color-border)] p-2.5 rounded-lg font-mono">
                          <span className="block text-[9px] text-[var(--color-muted)] uppercase">Level</span>
                          <span className={`text-sm font-bold mt-1 block ${selected.level === 'L3' ? 'text-[var(--color-danger)]' : selected.level === 'L2' ? 'text-[var(--color-warning)]' : 'text-[var(--color-accent)]'}`}>
                            {selected.level} — {selected.level === 'L1' ? 'Auto' : selected.level === 'L2' ? 'Approval' : 'Blocked'}
                          </span>
                        </div>
                      </div>

                      <div className="bg-[var(--color-accent-bg)] border border-[var(--color-accent)]/20 p-3 rounded-lg">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-accent)] font-mono">
                          <Sparkles className="size-3.5" />
                          <span>AI Recommendation: <span className="uppercase">{selected.recommendation}</span></span>
                        </div>
                        <p className="text-[var(--color-text-secondary)] leading-relaxed mt-1.5 text-[11px]">
                          {selected.recommendationRationale}
                        </p>
                      </div>

                      <div className="space-y-1 bg-[var(--color-danger-bg)] p-3 rounded-lg border border-[var(--color-danger)]/20">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-danger)] font-mono">
                          <ShieldAlert className="size-3.5" />
                          <span>Risk Assessment</span>
                        </div>
                        {selected.risks.length > 0 ? (
                          <ul className="mt-1.5 space-y-1">
                            {selected.risks.map((r, i) => (
                              <li key={i} className="flex items-start gap-2 text-[var(--color-text-secondary)] text-[11px]">
                                <span className="text-[var(--color-danger)] mt-0.5">•</span>
                                <span>{r}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-[var(--color-text-secondary)] leading-relaxed mt-1 text-[11px]">No specific risks identified.</p>
                        )}
                      </div>

                      <div className="space-y-1 bg-[var(--color-bg)] p-3 rounded-lg border border-[var(--color-border)]">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-text)] font-mono">
                          <CornerDownRight className="size-3.5 text-[var(--color-muted)]" />
                          <span>Alternatives</span>
                        </div>
                        {selected.alternatives.length > 0 ? (
                          <ul className="mt-1.5 space-y-1">
                            {selected.alternatives.map((alt, i) => (
                              <li key={i} className="flex items-start gap-2 text-[var(--color-text-secondary)] text-[11px]">
                                <span className="text-[var(--color-muted)] mt-0.5">{i + 1}.</span>
                                <span>{alt}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-[var(--color-text-secondary)] leading-relaxed mt-1 text-[11px]">No alternatives provided.</p>
                        )}
                      </div>

                      <div className="space-y-1 bg-[var(--color-warning-bg)] p-3 rounded-lg border border-[var(--color-warning)]/20">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-warning)] font-mono">
                          <Zap className="size-3.5" />
                          <span>Rollback Plan</span>
                        </div>
                        <p className="text-[var(--color-text-secondary)] leading-relaxed mt-1 text-[11px] font-mono text-[10px]">
                          {selected.rollbackPlan || 'No rollback plan provided.'}
                        </p>
                      </div>

                      <div className="bg-[var(--color-bg)] border border-[var(--color-border)] p-2.5 rounded-lg font-mono flex items-center gap-3">
                        <Timer className="size-3.5 text-[var(--color-muted)]" />
                        <span className="text-[10px] text-[var(--color-text-secondary)]">
                          Created: {new Date(selected.createdAt).toLocaleString()}
                        </span>
                        {selected.expiresAt && (
                          <>
                            <span className="text-[var(--color-muted)]">·</span>
                            <span className="text-[10px] text-[var(--color-warning)]">
                              Expires: {new Date(selected.expiresAt).toLocaleString()}
                            </span>
                          </>
                        )}
                      </div>
                      {selected.escalationCount > 0 && (
                        <div className="bg-[var(--color-warning-bg)] border border-[var(--color-warning)]/20 p-2.5 rounded-lg font-mono flex items-center gap-2">
                          <AlertTriangle className="size-3.5 text-[var(--color-warning)]" />
                          <span className="text-[10px] text-[var(--color-warning)] font-bold">
                            Escalated {selected.escalationCount}x — urgently needs your decision
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="p-4 bg-[var(--color-bg)] border-t border-[var(--color-border)] space-y-3">
                      {showNoteInput === selected.id && (
                        <input
                          type="text"
                          placeholder="Add a note to your decision (optional)..."
                          value={founderNote}
                          onChange={e => setFounderNote(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-solid)] font-mono text-[var(--color-text)] placeholder:text-[var(--color-muted)] focus:outline-none focus:border-[var(--color-accent)]/50"
                          onKeyDown={e => { if (e.key === 'Enter') handleReject(selected.id); if (e.key === 'Escape') { setShowNoteInput(null); setFounderNote(''); } }}
                        />
                      )}
                      <div className="flex gap-3">
                        <button onClick={() => { if (!showNoteInput) { setShowNoteInput(selected.id); } else { setShowNoteInput(null); setFounderNote(''); } }} className="px-2.5 py-2 text-[10px] font-mono text-[var(--color-muted)] hover:text-[var(--color-text-secondary)] rounded-lg hover:bg-[var(--color-surface-solid)] transition-all">
                          <EyeOff className="size-3.5" />
                        </button>
                        <button onClick={() => handleReject(selected.id)} disabled={actionLoading === selected.id}
                          className="flex-1 py-3 text-xs bg-transparent hover:bg-[var(--color-danger-bg)] text-[var(--color-danger)] hover:text-[var(--color-danger)] border border-[var(--color-danger)]/20 hover:border-[var(--color-danger)] rounded-xl transition-all font-mono font-bold tracking-wider uppercase flex items-center justify-center gap-1.5 disabled:opacity-50">
                          {actionLoading === selected.id ? <Loader2 className="size-4 animate-spin" /> : <X className="size-4" />} Reject
                        </button>
                        <button onClick={() => handleApprove(selected.id)} disabled={actionLoading === selected.id}
                          className="flex-1 py-3 text-xs bg-[var(--color-accent)] hover:bg-[var(--color-accent)]/95 text-white dark:text-[#141210] rounded-xl transition-all font-mono font-black tracking-wider uppercase flex items-center justify-center gap-1.5 border border-transparent disabled:opacity-50">
                          {actionLoading === selected.id ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Approve
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="solid-card p-12 rounded-xl flex flex-col items-center justify-center text-center">
                    <Eye className="size-8 text-[var(--color-muted)] mb-2" />
                    <p className="text-xs font-mono text-[var(--color-text-secondary)]">Select an approval to view details.</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {mode === 'history' && (
        <>
          <div className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-widest mb-3 flex items-center gap-2">
            <History className="size-3.5" />
            <span>Decision History — Last 30</span>
            <span className="h-px bg-[var(--color-border)] flex-1" />
          </div>
          {history.length === 0 ? (
            <div className="solid-card p-16 rounded-xl flex flex-col items-center justify-center text-center">
              <History className="size-10 text-[var(--color-muted)] mb-2" />
              <p className="text-xs font-mono text-[var(--color-text-secondary)]">No decisions recorded yet.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {history.map((h) => (
                <div key={h.id} className="solid-card p-3.5 rounded-xl border border-[var(--color-border)] flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded tracking-widest uppercase ${h.status === 'approved' ? 'bg-teal-50 dark:bg-teal-950/20 text-teal-600 dark:text-teal-400 border border-teal-200 dark:border-teal-500/30' : h.status === 'rejected' ? 'bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30' : 'bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30'}`}>
                        {h.status}
                      </span>
                      <span className="text-[9px] font-mono text-[var(--color-muted)]">{h.level} · {h.riskLevel}</span>
                    </div>
                    <p className="text-xs font-bold text-[var(--color-text)] truncate">{h.action}</p>
                    <p className="text-[10px] text-[var(--color-text-secondary)] font-mono mt-0.5">{h.department} · {h.agentName}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] font-mono text-[var(--color-muted)]">{h.decidedAt ? new Date(h.decidedAt).toLocaleString() : ''}</div>
                    <div className="text-[11px] font-bold font-mono mt-0.5 text-[var(--color-text)]">${h.estimatedCost.toFixed(0)}</div>
                    {h.founderNote && <div className="text-[9px] font-mono text-[var(--color-muted)] mt-0.5 italic max-w-[160px] truncate">"{h.founderNote}"</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {mode === 'stats' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="solid-card p-5 rounded-xl col-span-full">
            <h3 className="text-sm font-heading font-black text-[var(--color-text)] uppercase tracking-wider mb-4 flex items-center gap-2">
              <BarChart3 className="size-4 text-[var(--color-accent)]" />
              Approval System Overview
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Total Decisions', value: String(stats.total || 0), color: 'text-[var(--color-text)]' },
                { label: 'Approval Rate', value: `${stats.approvalRate || 0}%`, color: 'text-teal-500' },
                { label: 'Avg Response', value: `${stats.avgResponseTimeMinutes || 0}m`, color: 'text-[var(--color-accent)]' },
                { label: 'Pending', value: String(stats.pending || 0), color: 'text-[var(--color-warning)]' },
              ].map(s => (
                <div key={s.label} className="bg-[var(--color-bg)] border border-[var(--color-border)] p-3 rounded-lg">
                  <div className="text-[10px] font-mono text-[var(--color-muted)] uppercase">{s.label}</div>
                  <div className={`text-2xl font-black font-mono mt-1 ${s.color}`}>{s.value}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="solid-card p-5 rounded-xl">
            <h4 className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider mb-3">By Level</h4>
            <div className="space-y-2">
              {['L1', 'L2', 'L3'].map(l => {
                const count = (stats.byLevel as Record<string, number>)?.[l] || 0;
                const total = (stats.total as number) || 1;
                const pct = Math.round((count / total) * 100);
                return (
                  <div key={l}>
                    <div className="flex justify-between text-[11px] font-mono mb-1">
                      <span className="text-[var(--color-text)] font-bold">{l}</span>
                      <span className="text-[var(--color-muted)]">{count} ({pct}%)</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${l === 'L1' ? 'bg-teal-500' : l === 'L2' ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="solid-card p-5 rounded-xl">
            <h4 className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider mb-3">By Risk Level</h4>
            <div className="space-y-2">
              {['low', 'medium', 'high', 'critical'].map(r => {
                const count = (stats.byRisk as Record<string, number>)?.[r] || 0;
                const total = (stats.total as number) || 1;
                const pct = Math.round((count / total) * 100);
                const color = r === 'critical' ? 'bg-rose-500' : r === 'high' ? 'bg-amber-500' : r === 'medium' ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-muted)]';
                return (
                  <div key={r}>
                    <div className="flex justify-between text-[11px] font-mono mb-1">
                      <span className="font-bold capitalize text-[var(--color-text)]">{r}</span>
                      <span className="text-[var(--color-muted)]">{count} ({pct}%)</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
                      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="solid-card p-5 rounded-xl">
            <h4 className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider mb-3">By Category</h4>
            <div className="space-y-1.5 max-h-[200px] overflow-y-auto">
              {Object.entries((stats.byCategory as Record<string, number>) || {}).map(([cat, count]) => (
                <div key={cat} className="flex justify-between text-[11px] font-mono border-b border-[var(--color-border)] pb-1 last:border-0">
                  <span className="text-[var(--color-text-secondary)] capitalize">{cat.replace(/-/g, ' ')}</span>
                  <span className="text-[var(--color-text)] font-bold">{count}</span>
                </div>
              ))}
              {Object.keys((stats.byCategory as Record<string, number>) || {}).length === 0 && (
                <p className="text-[11px] text-[var(--color-muted)]">No data yet</p>
              )}
            </div>
          </div>

          <div className="solid-card p-5 rounded-xl col-span-full md:col-span-2">
            <h4 className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider mb-3">System Health</h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: 'Training Examples', value: String(stats.trainingExamples || 0) },
                { label: 'Rate Limit /hr', value: `${stats.currentRate || 0}/${stats.rateLimitPerHour || 10}` },
                { label: 'History Cap', value: String(stats.historyCap || 1000) },
                { label: 'Expired', value: String(stats.expired || 0) },
              ].map(s => (
                <div key={s.label} className="bg-[var(--color-bg)] border border-[var(--color-border)] p-3 rounded-lg">
                  <div className="text-[9px] font-mono text-[var(--color-muted)] uppercase">{s.label}</div>
                  <div className="text-sm font-bold font-mono text-[var(--color-text)] mt-0.5">{s.value}</div>
                </div>
              ))}
            </div>
            <div className="flex gap-2 mt-4">
              <span className={`px-2 py-1 text-[9px] font-mono rounded-full border ${(stats.currentRate as number || 0) < 8 ? 'border-teal-200 dark:border-teal-500/30 bg-teal-50 dark:bg-teal-950/20 text-teal-600 dark:text-teal-400' : 'border-amber-200 dark:border-amber-500/20 bg-amber-50 dark:bg-amber-950/10 text-amber-600 dark:text-amber-400'}`}>
                Rate Status: {(stats.currentRate as number || 0) < 8 ? 'Healthy' : 'Near Limit'}
              </span>
              <span className="px-2 py-1 text-[9px] font-mono rounded-full border border-[var(--color-border)] text-[var(--color-muted)]">
                Approved: {String(stats.approved || 0)}
              </span>
              <span className="px-2 py-1 text-[9px] font-mono rounded-full border border-[var(--color-border)] text-[var(--color-muted)]">
                Rejected: {String(stats.rejected || 0)}
              </span>
            </div>
          </div>
        </div>
      )}

      {mode === 'training' && (
        <>
          <div className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-widest mb-3 flex items-center gap-2">
            <BookOpen className="size-3.5" />
            <span>Training Examples — Classifier Learning Data</span>
            <span className="h-px bg-[var(--color-border)] flex-1" />
            <span className="text-[9px]">{training.length} samples</span>
          </div>
          <div className="solid-card p-4 rounded-xl">
            <p className="text-[11px] text-[var(--color-text-secondary)] font-mono mb-4 leading-relaxed">
              Every time you approve or reject, a training example is recorded. The classifier uses this to learn what you'd auto-approve vs. what needs review. Over time, the AI gets smarter about what reaches your queue.
            </p>
            {training.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center text-center">
                <BookOpen className="size-8 text-[var(--color-muted)] mb-2" />
                <p className="text-xs font-mono text-[var(--color-text-secondary)]">No training data yet. Decisions you make will appear here.</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[500px] overflow-y-auto">
                {training.map((ex: any, i: number) => (
                  <div key={i} className="flex items-start justify-between p-3 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full ${ex.founderDecision === 'approved' ? 'bg-teal-50 dark:bg-teal-950/20 text-teal-600' : 'bg-rose-50 dark:bg-rose-950/20 text-rose-600'}`}>
                          {ex.founderDecision}
                        </span>
                        <span className="text-[9px] font-mono text-[var(--color-muted)]">{ex.category}</span>
                      </div>
                      <p className="text-[11px] text-[var(--color-text)] truncate font-medium">{ex.action}</p>
                      {ex.amount > 0 && <p className="text-[10px] font-mono text-[var(--color-muted)] mt-0.5">Amount: ${ex.amount}</p>}
                    </div>
                    <div className="text-[9px] font-mono text-[var(--color-muted)] shrink-0">
                      {new Date(ex.timestamp).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
