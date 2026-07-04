import * as React from 'react';
import { api } from '../api/client';
import { Shield, ChevronDown, ChevronUp, RotateCcw, AlertTriangle } from 'lucide-react';

type TrustProfile = import('../../server/trust/types').TrustProfile;
type LevelChangeEvent = import('../../server/trust/types').LevelChangeEvent;

const LEVEL_BADGES: Record<string, string> = { L1: '🔴', L2: '🟡', L3: '🟢', L4: '🔵', L5: '💎' };
const LEVEL_COLORS: Record<string, string> = {
  L1: 'bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30',
  L2: 'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  L3: 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  L4: 'bg-blue-100 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
  L5: 'bg-purple-100 dark:bg-purple-950/30 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-500/30',
};
const LEVEL_LABELS: Record<string, string> = {
  L1: 'Read Only', L2: 'Draft & Suggest', L3: 'Auto Low-Risk', L4: 'Auto Medium-Risk', L5: 'Full Autonomous',
};

function timeAgo(ts: string): string {
  const sec = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (sec < 60) return 'just now';
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

export function TrustSystem() {
  const [profiles, setProfiles] = React.useState<TrustProfile[]>([]);
  const [events, setEvents] = React.useState<LevelChangeEvent[]>([]);
  const [stats, setStats] = React.useState<Record<string, unknown>>({});
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [tab, setTab] = React.useState<'profiles' | 'events'>('profiles');
  const [filterLevel, setFilterLevel] = React.useState<string>('all');

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, e, s] = await Promise.all([
        api.trust.list(),
        api.trust.events({ limit: 100 }),
        api.trust.stats(),
      ]);
      setProfiles(p.profiles || []);
      setEvents(e.events || []);
      setStats(s as Record<string, unknown>);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load trust data');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const selected = profiles.find(p => p.agentId === selectedId);

  const filteredProfiles = filterLevel === 'all'
    ? profiles
    : profiles.filter(p => p.currentLevel === filterLevel);

  const byLevel = (stats.byLevel as Record<string, number>) || {};

  const handlePromote = async (agentId: string) => {
    try {
      await api.trust.promote(agentId);
      await loadAll();
    } catch (err) { setError(err instanceof Error ? err.message : 'Promote failed'); }
  };

  const handleDemote = async (agentId: string) => {
    try {
      const result = await api.trust.demote(agentId);
      if (!result.success) { setError(result.reason); return; }
      await loadAll();
    } catch (err) { setError(err instanceof Error ? err.message : 'Demote failed'); }
  };

  const handleFreeze = async (agentId: string, frozen: boolean) => {
    try {
      await api.trust.config(agentId, { frozen });
      await loadAll();
    } catch (err) { setError(err instanceof Error ? err.message : 'Config failed'); }
  };

  if (loading && profiles.length === 0) {
    return (
      <div className="space-y-6 pt-2 select-none animate-pulse">
        <div className="border-b border-[var(--color-border)] pb-3">
          <div className="h-7 w-56 bg-[var(--color-surface)] rounded" />
          <div className="h-4 w-80 bg-[var(--color-surface)] rounded mt-2" />
        </div>
        <div className="grid grid-cols-5 gap-3">
          {Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-20 bg-[var(--color-surface)] rounded-xl" />)}
        </div>
        <div className="h-64 bg-[var(--color-surface)] rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pt-2 select-none">
      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-950/20 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700 ml-4">✕</button>
        </div>
      )}

      <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Shield className="size-5 text-[var(--color-accent)]" />
            AI Trust Graduation System
          </h2>
          <p className="text-xs text-[var(--color-muted)] mt-1">
            {profiles.length} agents tracked · {Object.values(byLevel).reduce((a: number, b: number) => a + b, 0) || 0} profiled
          </p>
        </div>
        <button onClick={loadAll} className="p-2 rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-surface)] transition-all">
          <RotateCcw className="size-4 text-[var(--color-muted)]" />
        </button>
      </div>

      {/* Stats by level */}
      <div className="grid grid-cols-5 gap-3">
        {['L1', 'L2', 'L3', 'L4', 'L5'].map(level => (
          <div key={level} className={`border border-[var(--color-border)] rounded-xl p-3 bg-[var(--color-surface)] ${LEVEL_COLORS[level]?.split(' ')[0] ? '' : ''}`}>
            <div className="flex items-center gap-1.5">
              <span className="text-lg">{LEVEL_BADGES[level]}</span>
              <span className="text-[10px] text-[var(--color-muted)] uppercase font-medium">{LEVEL_LABELS[level]}</span>
            </div>
            <div className="text-xl font-bold mt-1">{(byLevel[level] as number) || 0}</div>
          </div>
        ))}
      </div>

      {/* Activity summary */}
      <div className="flex gap-3 text-[11px]">
        <span className="text-emerald-600 dark:text-emerald-400 font-medium">
          ↗ {(stats.promoted24h as number) || 0} promoted today
        </span>
        <span className="text-red-600 dark:text-red-400 font-medium">
          ↘ {(stats.demoted24h as number) || 0} demoted today
        </span>
        {(stats.frozenCount as number) > 0 && (
          <span className="text-amber-600 dark:text-amber-400 font-medium">
            ❄ {(stats.frozenCount as number)} frozen
          </span>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-[var(--color-border)] pb-0.5">
        {[
          { id: 'profiles' as const, label: `Agent Trust (${profiles.length})` },
          { id: 'events' as const, label: `Level Changes (${events.length})` },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-3 py-2 text-xs font-medium rounded-t-lg border-b-2 transition-all ${
              tab === t.id
                ? 'border-[var(--color-accent)] text-[var(--color-accent)]'
                : 'border-transparent text-[var(--color-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            {t.label}
          </button>
        ))}
        <div className="flex-1" />
        <button onClick={() => api.trust.runChecks().then(loadAll)}
          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-surface)] text-[var(--color-muted)] transition-all">
          Run Checks
        </button>
        <button onClick={() => api.trust.seed().then(loadAll)}
          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-surface)] text-[var(--color-muted)] transition-all">
          Seed
        </button>
      </div>

      {/* TAB: Profiles */}
      {tab === 'profiles' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Level filter + list */}
          <div className="lg:col-span-1 space-y-2">
            <div className="flex gap-1 flex-wrap">
              {['all', 'L1', 'L2', 'L3', 'L4', 'L5'].map(l => (
                <button key={l} onClick={() => setFilterLevel(l)}
                  className={`px-2.5 py-1 text-[10px] font-medium rounded-lg border transition-all ${
                    filterLevel === l
                      ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                      : 'border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  {l === 'all' ? 'All' : `${LEVEL_BADGES[l]} ${l}`}
                </button>
              ))}
            </div>
            <div className="space-y-1 max-h-[60vh] overflow-y-auto pr-1">
              {filteredProfiles.length === 0 && (
                <div className="text-center py-12 text-xs text-[var(--color-muted)]">No agents at this level</div>
              )}
              {filteredProfiles.map(profile => (
                <button key={profile.agentId} onClick={() => setSelectedId(profile.agentId)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-all border ${
                    selectedId === profile.agentId
                      ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/10'
                      : 'border-transparent hover:bg-[var(--color-surface)]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium truncate">{profile.agentName}</span>
                    <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${LEVEL_COLORS[profile.currentLevel] || ''}`}>
                      {LEVEL_BADGES[profile.currentLevel]} {profile.currentLevel}
                    </span>
                  </div>
                  {profile.frozen && (
                    <span className="text-[10px] text-amber-500 mt-0.5 block">❄ Frozen</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Detail panel */}
          <div className="lg:col-span-2">
            {!selected && (
              <div className="border border-dashed border-[var(--color-border)] rounded-xl p-12 text-center">
                <Shield className="size-8 text-[var(--color-muted)] mx-auto" />
                <p className="text-sm font-medium text-[var(--color-text)] mt-2">Select an agent</p>
                <p className="text-xs text-[var(--color-muted)] mt-1">View trust profile, level history, and controls</p>
              </div>
            )}
            {selected && (
              <div className="space-y-4">
                {/* Agent header */}
                <div className="flex items-center justify-between border border-[var(--color-border)] rounded-xl p-4 bg-[var(--color-surface)]">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold">{selected.agentName}</h3>
                      <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${LEVEL_COLORS[selected.currentLevel] || ''}`}>
                        {LEVEL_BADGES[selected.currentLevel]} {selected.currentLevel} — {LEVEL_LABELS[selected.currentLevel]}
                      </span>
                      {selected.frozen && <span className="text-[10px] text-amber-500 font-medium">❄ Frozen</span>}
                    </div>
                    <div className="text-[10px] text-[var(--color-muted)] mt-1">
                      Since {new Date(selected.currentLevelSince).toLocaleDateString()} ·
                      Highest: {selected.highestLevel} · Lowest: {selected.lowestLevel} ·
                      {selected.promotionCount} promotions · {selected.demotionCount} demotions
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {selected.maxLevel && <span className="text-[10px] px-2 py-1 rounded bg-amber-100 dark:bg-amber-950/30 text-amber-700">Max: {selected.maxLevel}</span>}
                    {selected.minLevel && <span className="text-[10px] px-2 py-1 rounded bg-blue-100 dark:bg-blue-950/30 text-blue-700">Min: {selected.minLevel}</span>}
                  </div>
                </div>

                {/* Controls */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button onClick={() => handlePromote(selected.agentId)}
                    disabled={selected.currentLevel === 'L5'}
                    className="px-3 py-2 text-xs font-medium rounded-lg border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/10 disabled:opacity-40 transition-all cursor-pointer">
                    ↗ Promote
                  </button>
                  <button onClick={() => handleDemote(selected.agentId)}
                    disabled={selected.currentLevel === 'L1'}
                    className="px-3 py-2 text-xs font-medium rounded-lg border border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/10 disabled:opacity-40 transition-all cursor-pointer">
                    ↘ Demote
                  </button>
                  <button onClick={() => handleFreeze(selected.agentId, !selected.frozen)}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border transition-all cursor-pointer ${
                      selected.frozen
                        ? 'border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50'
                        : 'border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-50'
                    }`}>
                    {selected.frozen ? '🔓 Unfreeze' : '❄ Freeze'}
                  </button>
                </div>

                {/* Stats */}
                <div className="border border-[var(--color-border)] rounded-xl p-4 bg-[var(--color-surface)]">
                  <div className="text-[10px] font-semibold text-[var(--color-muted)] uppercase tracking-wider mb-3">Performance Stats</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <span className="text-[10px] text-[var(--color-muted)] block">Drafts</span>
                      <span className="text-sm font-bold">{selected.stats.totalDrafts}</span>
                      <span className="text-[10px] text-[var(--color-muted)] ml-1">({selected.stats.approvedDrafts}✓/{selected.stats.rejectedDrafts}✗)</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--color-muted)] block">Approval Rate</span>
                      <span className={`text-sm font-bold ${selected.stats.approvalRate >= 0.95 ? 'text-emerald-600' : selected.stats.approvalRate >= 0.85 ? 'text-amber-600' : 'text-red-600'}`}>
                        {(selected.stats.approvalRate * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--color-muted)] block">Auto Actions</span>
                      <span className="text-sm font-bold">{selected.stats.autoActions}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--color-muted)] block">Violations</span>
                      <span className={`text-sm font-bold ${selected.stats.policyViolations > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                        {selected.stats.policyViolations}
                      </span>
                    </div>
                  </div>
                  {(selected.stats.securityIncidents > 0 || selected.stats.customerComplaints > 0 || selected.stats.financialLosses > 0) && (
                    <div className="mt-3 flex gap-2 flex-wrap">
                      {selected.stats.securityIncidents > 0 && (
                        <span className="text-[10px] px-2 py-1 rounded bg-red-100 dark:bg-red-950/30 text-red-700">🔴 {selected.stats.securityIncidents} security incidents</span>
                      )}
                      {selected.stats.customerComplaints > 0 && (
                        <span className="text-[10px] px-2 py-1 rounded bg-orange-100 dark:bg-orange-950/30 text-orange-700">⚠ {selected.stats.customerComplaints} complaints</span>
                      )}
                      {selected.stats.financialLosses > 0 && (
                        <span className="text-[10px] px-2 py-1 rounded bg-red-100 dark:bg-red-950/30 text-red-700">💰 {selected.stats.financialLosses} financial losses</span>
                      )}
                    </div>
                  )}
                </div>

                {/* Level History */}
                {selected.history.length > 0 && (
                  <div className="border border-[var(--color-border)] rounded-xl p-4 bg-[var(--color-surface)]">
                    <div className="text-[10px] font-semibold text-[var(--color-muted)] uppercase tracking-wider mb-3">Level History</div>
                    <div className="space-y-1 max-h-48 overflow-y-auto">
                      {[...selected.history].reverse().map((h, i) => (
                        <div key={i} className="flex items-center gap-2 text-[11px] py-1.5 border-b border-[var(--color-border)] last:border-0">
                          <span>{h.trigger === 'auto_promote' || h.trigger === 'manual_promote' || h.trigger === 'founder_approve' ? '🟢' : '🔴'}</span>
                          <span className={`font-medium px-1.5 py-0.5 rounded text-[10px] ${LEVEL_COLORS[h.from] || ''}`}>{h.from}</span>
                          <span className="text-[var(--color-muted)]">→</span>
                          <span className={`font-medium px-1.5 py-0.5 rounded text-[10px] ${LEVEL_COLORS[h.to] || ''}`}>{h.to}</span>
                          <span className="text-[var(--color-muted)] truncate flex-1">{h.reason}</span>
                          <span className="text-[10px] text-[var(--color-muted)] shrink-0">{timeAgo(h.timestamp)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selected.history.length === 0 && (
                  <div className="border border-dashed border-[var(--color-border)] rounded-xl p-6 text-center text-xs text-[var(--color-muted)]">
                    No level changes yet. Agent is at starting level.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: Events */}
      {tab === 'events' && (
        <div className="space-y-1">
          {events.length === 0 && (
            <div className="text-center py-16 text-[var(--color-muted)]">
              <div className="text-sm">No level change events</div>
              <div className="text-xs mt-1">Events appear when agents are promoted or demoted</div>
            </div>
          )}
          {events.map((e, i) => (
            <div key={i} className="flex items-center gap-2 border border-[var(--color-border)] rounded-lg p-2.5 text-[11px] bg-[var(--color-surface)]">
              <span>{e.trigger === 'auto_promote' || e.trigger === 'manual_promote' || e.trigger === 'founder_approve' ? '🟢' : '🔴'}</span>
              <span className="font-medium">{e.agentName}</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${LEVEL_COLORS[e.from] || ''}`}>{e.from}</span>
              <span className="text-[var(--color-muted)]">→</span>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${LEVEL_COLORS[e.to] || ''}`}>{e.to}</span>
              <span className="text-[var(--color-muted)] truncate flex-1">{e.reason}</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                e.auto ? 'bg-blue-100 dark:bg-blue-950/30 text-blue-700' : 'bg-amber-100 dark:bg-amber-950/30 text-amber-700'
              }`}>
                {e.auto ? 'auto' : 'manual'}
              </span>
              <span className="text-[10px] text-[var(--color-muted)] shrink-0">{timeAgo(e.timestamp)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="border-t border-[var(--color-border)] pt-3 text-[10px] text-[var(--color-muted)]">
        AI Trust Graduation System — agents earn trust level-by-level through proven performance.
      </div>
    </div>
  );
}
