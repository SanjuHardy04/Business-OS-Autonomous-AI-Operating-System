import * as React from 'react';
import { api } from '../api/client';
import type { Department } from '../types';
import { RefreshCw, ExternalLink, Activity, Clock, Cpu, Shield, Users } from 'lucide-react';

const DEPT_NAMES: Record<string, string> = {
  'exec-ops': 'Executive & Financial',
  'sec-risk': 'Security, Risk & Compliance',
  'engineering': 'Core Engineering & Product',
  'marketing': 'Marketing, Growth & Analytics',
  'sales': 'Sales, Intelligence & Support',
};

const DEPT_ICONS: Record<string, string> = {
  'exec-ops': '🏢', 'sec-risk': '🛡️', 'engineering': '⚙️',
  'marketing': '📈', 'sales': '🤝',
};

const DEPT_ORDER = ['exec-ops', 'sec-risk', 'engineering', 'marketing', 'sales'];

function statusColor(s: string) {
  const map: Record<string, string> = {
    active: 'bg-emerald-500', degraded: 'bg-amber-400', error: 'bg-rose-500',
    paused: 'bg-amber-300', killed: 'bg-red-600', offline: 'bg-zinc-400 dark:bg-zinc-600',
  };
  return map[s] || 'bg-zinc-400';
}

function statusLabel(s: string) {
  const map: Record<string, string> = {
    active: 'Active', degraded: 'Degraded', error: 'Error',
    paused: 'Paused', killed: 'Killed', offline: 'Offline',
  };
  return map[s] || s;
}

function AutonomyBadge({ level }: { level: number }) {
  const colors: Record<number, string> = {
    1: 'bg-rose-100 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-500/30',
    2: 'bg-amber-100 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-500/30',
    3: 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30',
  };
  const labels: Record<number, string> = { 1: 'L1', 2: 'L2', 3: 'L3' };
  return <span className={`text-[9px] font-mono font-bold px-1 py-0.5 rounded-full border ${colors[level] || ''}`}>{labels[level] || `L${level}`}</span>;
}

function Dot({ status }: { status: string }) {
  return <span className={`inline-block size-2 rounded-full ${statusColor(status)}`} title={statusLabel(status)} />;
}

/* ─── Agent Detail Modal ─── */
function DetailModal({ agent, onClose }: { agent: Department; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="fixed inset-0 bg-black/30 backdrop-blur-sm" />
      <div className="relative w-full max-w-lg bg-white dark:bg-[#1c1917] border border-[var(--color-border)] rounded-2xl shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="p-5 space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <span className="text-2xl">{agent.icon}</span>
              <div>
                <h3 className="text-sm font-bold text-[var(--color-text)]">{agent.name}</h3>
                <p className="text-[10px] text-[var(--color-muted)] mt-0.5 leading-relaxed">{agent.role}</p>
              </div>
            </div>
            <button onClick={onClose} className="p-1 hover:bg-[var(--color-surface-secondary)] rounded text-[var(--color-muted)] transition-colors">
              <ExternalLink className="size-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[10px]">
            <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-2 space-y-1">
              <span className="text-[var(--color-muted)] flex items-center gap-1"><Cpu className="size-2.5" /> Model</span>
              <span className="text-[var(--color-text)] font-medium block">{agent.model}</span>
              <span className="text-[var(--color-muted)]">Backup: {agent.backupModel}</span>
            </div>
            <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-2 space-y-1">
              <span className="text-[var(--color-muted)] flex items-center gap-1"><Shield className="size-2.5" /> Status</span>
              <span className={`font-medium flex items-center gap-1.5 ${agent.status === 'active' ? 'text-emerald-500' : agent.status === 'error' ? 'text-rose-500' : agent.status === 'degraded' ? 'text-amber-400' : 'text-[var(--color-muted)]'}`}>
                <Dot status={agent.status} /> {statusLabel(agent.status)}
              </span>
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[10px] text-[var(--color-muted)] flex items-center gap-1"><Activity className="size-2.5" /> Current Task</span>
            <p className="text-xs text-[var(--color-text)] bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-2.5 leading-relaxed">{agent.currentTask}</p>
          </div>

          {agent.metrics.length > 0 && (
            <div className="space-y-1">
              <span className="text-[10px] text-[var(--color-muted)]">Metrics</span>
              <div className="grid grid-cols-3 gap-1.5">
                {agent.metrics.map((m, i) => (
                  <div key={i} className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-2 text-center">
                    <span className="text-[9px] text-[var(--color-muted)] block">{m.label}</span>
                    <span className="text-xs font-semibold text-[var(--color-text)]">{m.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 text-[10px]">
            <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-2">
              <span className="text-[var(--color-muted)]">Autonomy</span>
              <span className="text-[var(--color-text)] font-medium block mt-0.5"><AutonomyBadge level={agent.autonomyLevel} /></span>
            </div>
            <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-2">
              <span className="text-[var(--color-muted)]">Budget</span>
              <span className="text-[var(--color-text)] font-medium block">${agent.dailyBudget}/day</span>
              <span className="text-[var(--color-muted)]">${agent.costToday} spent</span>
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px] text-[var(--color-muted)] pt-1 border-t border-[var(--color-border)]">
            <span className="flex items-center gap-1"><Clock className="size-2.5" /> {agent.lastAction}</span>
            <span>{agent.lastActionTime}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Main Component ─── */
export function OrgChart() {
  const [agents, setAgents] = React.useState<Department[]>([]);
  const [prevMap, setPrevMap] = React.useState<Record<string, string>>({});
  const [loading, setLoading] = React.useState(true);
  const [selected, setSelected] = React.useState<Department | null>(null);
  const [lastUpdated, setLastUpdated] = React.useState('');

  const fetch = React.useCallback(async () => {
    try {
      const data = await api.agents.list() as unknown as Department[];
      setPrevMap(p => {
        const m: Record<string, string> = {};
        for (const a of data) m[a.id] = a.status;
        return m;
      });
      setAgents(data);
      setLastUpdated(new Date().toLocaleTimeString());
    } catch {} finally { setLoading(false); }
  }, []);

  React.useEffect(() => {
    fetch();
    const iv = setInterval(fetch, 30000);
    const vis = () => { if (!document.hidden) fetch(); };
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', vis); };
  }, [fetch]);

  const orchestrators = agents.filter(a => a.tier === 'orchestrator');
  const heads = agents.filter(a => a.tier === 'head');
  const deptMap: Record<string, Department[]> = { 'exec-ops': [], 'sec-risk': [], engineering: [], marketing: [], sales: [] };
  const noDept: Department[] = [];

  for (const a of agents) {
    if (a.tier === 'orchestrator' || a.tier === 'head') continue;
    if (a.departmentId && deptMap[a.departmentId]) deptMap[a.departmentId].push(a);
    else noDept.push(a);
  }

  if (loading && agents.length === 0) {
    return <div className="flex items-center justify-center py-32 text-[var(--color-muted)] font-mono text-sm">Loading agent structure...</div>;
  }

  return (
    <div className="space-y-4 pt-2 select-none">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h2 className="text-xl font-semibold text-[var(--color-text)] tracking-tight">AI Org Structure</h2>
          <p className="text-xs text-[var(--color-muted)] mt-1">{agents.length} agents · {agents.filter(a => a.status === 'active').length} active · {lastUpdated && <>Updated {lastUpdated}</>}</p>
        </div>
        <div className="flex items-center gap-3 text-[10px] text-[var(--color-muted)]">
          <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-emerald-500" /> Active</span>
          <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-amber-400" /> Degraded</span>
          <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-rose-500" /> Error</span>
          <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-zinc-400" /> Offline</span>
          <button onClick={fetch} className="flex items-center gap-1 px-2 py-1 border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-surface-secondary)] transition-all">
            <RefreshCw className={`size-3 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* ─── ORCHESTRATORS ─── */}
      {orchestrators.length > 0 && (
        <div className="flex flex-col items-center">
          <div className="flex items-center justify-center gap-4 flex-wrap">
            {orchestrators.map(o => (
              <button key={o.id} onClick={() => setSelected(o)} className="group relative z-10 inline-flex items-center gap-3 px-5 py-3 rounded-xl border-2 border-amber-200/50 dark:border-amber-500/20 bg-gradient-to-b from-amber-50/40 to-transparent dark:from-amber-950/10 hover:from-amber-50/80 dark:hover:from-amber-950/20 transition-all">
                <span className="text-2xl">{o.icon}</span>
                <div className="text-left">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-amber-700 dark:text-amber-400">{o.name}</span>
                    <Dot status={o.status} />
                    <span className="text-[9px] text-[var(--color-muted)]">{statusLabel(o.status)}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[9px] text-[var(--color-text-secondary)]">{o.model}</span>
                    <AutonomyBadge level={o.autonomyLevel} />
                  </div>
                </div>
              </button>
            ))}
          </div>

          {/* Vertical connector from orchestrators */}
          <div className="relative flex flex-col items-center">
            <div className="w-[2px] h-7 bg-gradient-to-b from-amber-400/60 to-amber-400/30" />
            <div className="absolute -bottom-0.5 size-2 rounded-full bg-amber-400/60 ring-2 ring-amber-200 dark:ring-amber-600" />
          </div>
          {/* Horizontal bar connecting all heads */}
          <div className="relative w-full max-w-5xl">
            <div className="absolute top-0 left-[10%] right-[10%] h-[2px] bg-amber-400/40 rounded-full" />
            {DEPT_ORDER.map((_, i) => (
              <div key={i} className="absolute -top-[3px]" style={{ left: `${10 + i * 20}%` }}>
                <div className="size-2 rounded-full bg-amber-400/50 ring-2 ring-amber-200/50 dark:ring-amber-600/50" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── 5 DEPARTMENT COLUMNS ─── */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3 max-w-5xl mx-auto">
        {DEPT_ORDER.map(deptId => {
          const head = heads.find(h => h.departmentId === deptId);
          const workers = deptMap[deptId] || [];
          return (
            <div key={deptId} className="relative flex flex-col items-center pt-5">
              {/* Vertical connector from horizontal bar to department */}
              <div className="absolute top-0 w-[2px] h-5 bg-gradient-to-b from-amber-400/40 to-amber-400/20" />
              {/* Junction dot */}
              <div className="absolute top-[18px] size-1.5 rounded-full bg-amber-400/50" />

              {/* Department Head */}
              {head ? (
                <button onClick={() => setSelected(head)} className={`w-full text-left border rounded-lg p-2.5 transition-all hover:border-[var(--color-accent)]/40 group ${prevMap[head.id] && prevMap[head.id] !== head.status ? 'animate-pulse' : ''}`} style={{ borderColor: 'var(--color-border)' }}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-base">{head.icon}</span>
                    <span className="text-[10px] font-semibold text-[var(--color-text)] truncate flex-1">{head.name}</span>
                    <Dot status={head.status} />
                  </div>
                  <div className="flex items-center gap-1 text-[9px] text-[var(--color-muted)] truncate">
                    <Cpu className="size-2.5 flex-shrink-0" />
                    <span className="truncate">{head.model}</span>
                    <AutonomyBadge level={head.autonomyLevel} />
                  </div>
                  <p className="text-[8px] text-[var(--color-muted)] mt-1 leading-tight line-clamp-1">{head.currentTask}</p>
                </button>
              ) : (
                <div className="w-full text-center py-4 text-[9px] text-[var(--color-muted)] border border-dashed border-[var(--color-border)] rounded-lg">
                  {DEPT_ICONS[deptId]} {DEPT_NAMES[deptId]}
                </div>
              )}

              {/* Vertical connector from head to workers */}
              {workers.length > 0 && (
                <div className="relative flex flex-col items-center py-0.5">
                  <div className="w-[2px] h-3 bg-gradient-to-b from-amber-400/30 to-amber-400/10" />
                  <div className="absolute -bottom-0.5 size-1.5 rounded-full bg-amber-400/40" />
                </div>
              )}

              {/* Workers compact grid */}
              {workers.length > 0 && (
                <div className="w-full space-y-1 mt-1">
                  {workers.map(w => (
                    <button
                      key={w.id}
                      onClick={() => setSelected(w)}
                      className={`w-full flex items-center gap-1.5 text-left px-2 py-1 rounded-lg border border-transparent hover:border-[var(--color-border)] hover:bg-[var(--color-surface-secondary)]/50 transition-all text-[10px] group ${prevMap[w.id] && prevMap[w.id] !== w.status ? 'animate-pulse' : ''}`}
                    >
                      <span className="flex-shrink-0 text-sm leading-none">{w.icon}</span>
                      <span className="truncate text-[var(--color-text)] flex-1">{w.name}</span>
                      <span className="flex-shrink-0"><Dot status={w.status} /></span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Unassigned agents */}
      {noDept.length > 0 && (
        <div className="max-w-5xl mx-auto pt-2">
          <div className="rounded-lg border border-dashed border-[var(--color-border)] p-3">
            <div className="flex items-center gap-1.5 mb-2 text-[10px] text-[var(--color-muted)]">
              <Users className="size-3" /> Unassigned ({noDept.length})
            </div>
            <div className="flex flex-wrap gap-1.5">
              {noDept.map(a => (
                <button key={a.id} onClick={() => setSelected(a)} className="flex items-center gap-1 px-2 py-1 text-[10px] border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-surface-secondary)] transition-all">
                  <span className="text-sm">{a.icon}</span>
                  <span className="text-[var(--color-text)]">{a.name}</span>
                  <Dot status={a.status} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {selected && <DetailModal agent={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
