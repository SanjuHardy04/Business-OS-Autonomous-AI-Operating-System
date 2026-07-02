import * as React from 'react';
import { Scale, Shield, DollarSign, Heart, Lightbulb, TrendingUp, RotateCcw, ChevronDown, ChevronRight, CheckCircle, XCircle, Clock, AlertTriangle, Undo2 } from 'lucide-react';
import { api } from '../api/client';

export function PriorityDashboard() {
  const [conflicts, setConflicts] = React.useState<any[]>([]);
  const [stats, setStats] = React.useState<any>({});
  const [overrides, setOverrides] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [filter, setFilter] = React.useState('');
  const [expanded, setExpanded] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState('');

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [c, s, o] = await Promise.all([
        api.priority.list(filter || undefined),
        api.priority.stats(),
        api.priority.overrides(20),
      ]);
      setConflicts(c);
      setStats(s);
      setOverrides(o.overrides);
    } catch {
      setMessage('Failed to load priority data');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const handleOverride = async (conflictId: string, action: string) => {
    try {
      await api.priority.override({ conflictId, chosenAction: action, reason: 'Founder override', overriddenBy: 'founder' });
      await loadAll();
      setMessage(`Override applied: ${action}`);
      setTimeout(() => setMessage(''), 3000);
    } catch {
      setMessage('Override failed');
    }
  };

  const handleUndo = async (overrideId: string) => {
    try {
      const result = await api.priority.undo(overrideId);
      setMessage(result.reason);
      await loadAll();
      setTimeout(() => setMessage(''), 3000);
    } catch {
      setMessage('Undo failed');
    }
  };

  const levelIcon = (level: string) => {
    switch (level) {
      case 'security': return <Shield className="size-3 text-rose-500" />;
      case 'finance': return <DollarSign className="size-3 text-amber-500" />;
      case 'trust': return <Heart className="size-3 text-violet-500" />;
      case 'strategy': return <Lightbulb className="size-3 text-blue-500" />;
      case 'growth': return <TrendingUp className="size-3 text-emerald-500" />;
      default: return <Scale className="size-3" />;
    }
  };

  const levelColor = (level: string) => {
    switch (level) {
      case 'security': return 'bg-rose-100 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30';
      case 'finance': return 'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30';
      case 'trust': return 'bg-violet-100 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-500/30';
      case 'strategy': return 'bg-blue-100 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30';
      case 'growth': return 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30';
      default: return 'bg-[#f1ede8] dark:bg-[#2a2724] text-[#8a8075] dark:text-[#87807a]';
    }
  };

  const statusIcon = (status: string) => {
    switch (status) {
      case 'resolved': return <CheckCircle className="size-3.5 text-emerald-500" />;
      case 'open': return <AlertTriangle className="size-3.5 text-amber-500" />;
      case 'overridden': return <Scale className="size-3.5 text-violet-500" />;
      case 'expired': return <Clock className="size-3.5 text-[#8a8075]" />;
      default: return <Clock className="size-3.5" />;
    }
  };

  if (loading) {
    return <div className="py-24 text-center text-sm text-[#8a8075] dark:text-[#87807a]">Loading priority system...</div>;
  }

  const filters = [
    { value: '', label: 'All' },
    { value: 'open', label: 'Open' },
    { value: 'resolved', label: 'Resolved' },
    { value: 'overridden', label: 'Overridden' },
  ];

  return (
    <div className="space-y-6 pt-2 select-none">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e8e4de] dark:border-[#2a2724] pb-4">
        <div>
          <h2 className="text-xl font-semibold text-[#1c1917] dark:text-[#f0ece6] tracking-tight flex items-center gap-2">
            <Scale className="size-5 text-[#2b6f4c] dark:text-[#4ade80]" />
            Decision Priority System
          </h2>
          <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mt-1">
            Security &gt; Finance &gt; Trust &gt; Strategy &gt; Growth — when AIs disagree, priority wins
          </p>
        </div>
        <button onClick={loadAll} className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
          <RotateCcw className="size-3" /> Refresh
        </button>
      </div>

      {message && (
        <div className="px-3 py-2 text-xs rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
          {message}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-5 gap-2">
        {[
          { label: 'Total', value: stats.total || 0, color: 'text-[#1c1917] dark:text-[#f0ece6]' },
          { label: 'Open', value: stats.open || 0, color: 'text-amber-500' },
          { label: 'Resolved', value: stats.resolved || 0, color: 'text-emerald-500' },
          { label: 'Overridden', value: stats.overridden || 0, color: 'text-violet-500' },
          { label: 'Expired', value: stats.expired || 0, color: 'text-[#8a8075]' },
        ].map(s => (
          <div key={s.label} className="border border-[#e8e4de] dark:border-[#2a2724] rounded-xl bg-white dark:bg-[#1c1917] px-3 py-2.5 text-center">
            <div className={`text-lg font-bold ${s.color}`}>{s.value}</div>
            <div className="text-[10px] text-[#8a8075] dark:text-[#87807a]">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Level hierarchy */}
      <div className="border border-[#e8e4de] dark:border-[#2a2724] rounded-xl bg-white dark:bg-[#1c1917] p-3">
        <div className="text-xs font-medium text-[#1c1917] dark:text-[#f0ece6] mb-2">Priority Hierarchy</div>
        <div className="flex gap-1.5">
          {[
            { level: 'security', label: 'Security', rank: 1 },
            { level: 'finance', label: 'Finance', rank: 2 },
            { level: 'trust', label: 'Trust', rank: 3 },
            { level: 'strategy', label: 'Strategy', rank: 4 },
            { level: 'growth', label: 'Growth', rank: 5 },
          ].map(l => (
            <div key={l.level} className={`flex-1 text-center px-2 py-1.5 rounded-lg text-[10px] font-medium border ${levelColor(l.level)}`}>
              {levelIcon(l.level)} <span className="ml-1">#{l.rank} {l.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Filter */}
      <div className="flex gap-2 flex-wrap">
        {filters.map(f => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${
              filter === f.value
                ? 'border-emerald-500 dark:border-emerald-400 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 font-medium'
                : 'border-[#e8e4de] dark:border-[#2a2724] text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Conflict list */}
      <div className="space-y-2">
        {conflicts.length === 0 ? (
          <div className="text-center py-16 text-sm text-[#8a8075] dark:text-[#87807a]">No conflicts found</div>
        ) : (
          conflicts.map(conflict => (
            <div key={conflict.id} className="border border-[#e8e4de] dark:border-[#2a2724] rounded-xl bg-white dark:bg-[#1c1917] overflow-hidden">
              <button
                onClick={() => setExpanded(expanded === conflict.id ? null : conflict.id)}
                className="w-full flex items-center justify-between px-4 py-3 hover:bg-[#f8f6f2]/50 dark:hover:bg-[#141210]/50 transition-all"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  {expanded === conflict.id ? <ChevronDown className="size-4 text-[#8a8075]" /> : <ChevronRight className="size-4 text-[#8a8075]" />}
                  {statusIcon(conflict.status)}
                  <div className="flex-1 min-w-0 text-left">
                    <span className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">{conflict.title}</span>
                    <span className="ml-2 text-[10px] text-[#8a8075] dark:text-[#87807a]">{conflict.resource}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  {conflict.winner === 'founder' ? (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-violet-100 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300 font-medium">Founder</span>
                  ) : conflict.winner ? (
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${levelColor(conflict.proposals?.find((p: any) => p.agentId === conflict.winner)?.priorityLevel || '')}`}>
                      {conflict.proposals?.find((p: any) => p.agentId === conflict.winner)?.priorityLevel}
                    </span>
                  ) : null}
                  <span className="text-[10px] text-[#8a8075]">{new Date(conflict.createdAt).toLocaleDateString()}</span>
                </div>
              </button>

              {expanded === conflict.id && (
                <div className="border-t border-[#e8e4de] dark:border-[#2a2724] px-4 py-3 bg-[#f8f6f2]/50 dark:bg-[#141210]/50">
                  {conflict.description && (
                    <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mb-3">{conflict.description}</p>
                  )}

                  <div className="text-xs font-medium text-[#1c1917] dark:text-[#f0ece6] mb-2">Proposals</div>
                  <div className="space-y-2 mb-3">
                    {(conflict.proposals || []).sort((a: any, b: any) => {
                      const rank: Record<string, number> = { security: 1, finance: 2, trust: 3, strategy: 4, growth: 5 };
                      return (rank[a.priorityLevel] || 99) - (rank[b.priorityLevel] || 99);
                    }).map((prop: any, i: number) => (
                      <div key={i} className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
                        prop.agentId === conflict.winner
                          ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-500/30'
                          : 'bg-white dark:bg-[#1c1917] border-[#e8e4de] dark:border-[#2a2724]'
                      }`}>
                        <div className="flex items-center gap-2">
                          {levelIcon(prop.priorityLevel)}
                          <span className="font-medium text-[#1c1917] dark:text-[#f0ece6]">{prop.agentName}</span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${levelColor(prop.priorityLevel)}`}>
                            #{PRIORITY_RANK[prop.priorityLevel as keyof typeof PRIORITY_RANK] || '?'} {prop.priorityLevel}
                          </span>
                          {prop.agentId === conflict.winner && (
                            <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">← Winner</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-[#8a8075] dark:text-[#87807a]">
                          <span>Confidence: {prop.confidence}%</span>
                          {prop.costImpact > 0 && <span>${prop.costImpact}</span>}
                          <span className="text-[#1c1917] dark:text-[#f0ece6]">{prop.suggestedAction}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {conflict.resolution && (
                    <div className="text-xs text-[#57534e] dark:text-[#a8a09a] mb-3">
                      <span className="font-medium text-[#1c1917] dark:text-[#f0ece6]">Resolution:</span> {conflict.resolution}
                    </div>
                  )}

                  {conflict.status === 'resolved' && conflict.winner !== 'founder' && (
                    <div className="flex gap-2 pt-1">
                      {conflict.proposals?.filter((p: any) => p.agentId !== conflict.winner).map((p: any) => (
                        <button
                          key={p.agentId}
                          onClick={() => handleOverride(conflict.id, p.suggestedAction)}
                          className="flex items-center gap-1 px-2.5 py-1 text-[10px] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-amber-50 dark:hover:bg-amber-950/10 hover:border-amber-200 dark:hover:border-amber-500/30 transition-all"
                        >
                          <Scale className="size-3" /> Override: {p.suggestedAction}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Recent Overrides */}
      {overrides.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6] mb-2 flex items-center gap-1.5">
            <Scale className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
            Recent Founder Overrides
          </h3>
          <div className="space-y-1">
            {overrides.slice(0, 10).map(o => (
              <div key={o.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] text-xs">
                <div className="flex items-center gap-2">
                  <Scale className="size-3.5 text-violet-500" />
                  <span className="text-[#1c1917] dark:text-[#f0ece6]">{o.chosenAction}</span>
                  <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">{o.reason}</span>
                  {o.undone && <span className="text-[10px] px-1 py-0.5 rounded bg-rose-100 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">Undone</span>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">{new Date(o.createdAt).toLocaleTimeString()}</span>
                  {!o.undone && (
                    <button onClick={() => handleUndo(o.id)} className="flex items-center gap-1 px-2 py-1 text-[10px] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-all">
                      <Undo2 className="size-2.5" /> Undo
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const PRIORITY_RANK: Record<string, number> = {
  security: 1, finance: 2, trust: 3, strategy: 4, growth: 5,
};
