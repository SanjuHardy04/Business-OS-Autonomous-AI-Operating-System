import * as React from 'react';
import {
  Crown, ChevronDown, ChevronRight, Activity,
  Zap, Globe, Shield, Bot, Cpu,
  Wifi, WifiOff, ArrowDown, RefreshCw, Clock, Users
} from 'lucide-react';
import type { Department, LiveLog } from '../types';
import { api } from '../api/client';

interface CommandFlowProps {
  departments: Department[];
  onOpenDetail: (dept: Department) => void;
}

const DEPT_ICONS: Record<string, React.ReactNode> = {
  CS: <Bot className="size-4" />,
  MA: <Activity className="size-4" />,
  EN: <Shield className="size-4" />,
  RE: <Globe className="size-4" />,
  FI: <Zap className="size-4" />,
};

const DEPT_LABELS: Record<string, string> = {
  CS: 'Customer Success',
  MA: 'Marketing Analytics',
  EN: 'Engineering',
  RE: 'Research',
  FI: 'Finance',
};

const DEPT_ACCENTS: Record<string, string> = {
  CS: '--color-accent',
  MA: '--color-secondary',
  EN: '--color-warning',
  RE: '--color-danger',
  FI: '--color-success',
};

function statusColor(status: string): string {
  if (status === 'active') return 'var(--color-success)';
  if (status === 'degraded') return 'var(--color-warning)';
  return 'var(--color-muted)';
}

function statusDot(status: string): string {
  if (status === 'active') return 'bg-[var(--color-success)] shadow-[0_0_6px_var(--color-success)]';
  if (status === 'degraded') return 'bg-[var(--color-warning)] shadow-[0_0_6px_var(--color-warning)]';
  return 'bg-[var(--color-muted)]';
}

function isConnected(status: string): boolean {
  return status === 'active' || status === 'degraded';
}

export function CommandFlow({ departments, onOpenDetail }: CommandFlowProps) {
  const [liveLogs, setLiveLogs] = React.useState<LiveLog[]>([]);
  const [expandedHeads, setExpandedHeads] = React.useState<Record<string, boolean>>({});
  const pollRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

  const orchestrator = React.useMemo(
    () => departments.find(d => d.tier === 'orchestrator'),
    [departments]
  );

  const heads = React.useMemo(
    () => departments.filter(d => d.tier === 'head'),
    [departments]
  );

  const workersByHead = React.useMemo(() => {
    const map: Record<string, Department[]> = {};
    for (const head of heads) {
      map[head.id] = departments.filter(
        w => w.tier === 'worker' && w.departmentHeadId === head.id
      );
    }
    return map;
  }, [departments, heads]);

  const logByDept = React.useMemo(() => {
    const map: Record<string, LiveLog[]> = {};
    for (const log of liveLogs) {
      const deptKey = log.department.toUpperCase().slice(0, 2);
      if (!map[deptKey]) map[deptKey] = [];
      if (map[deptKey].length < 2) map[deptKey].push(log);
    }
    return map;
  }, [liveLogs]);

  React.useEffect(() => {
    function fetchLogs() {
      api.logs.list().then(setLiveLogs).catch(() => {});
    }
    fetchLogs();
    pollRef.current = setInterval(fetchLogs, 4000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  const anyOnline = departments.some(d => isConnected(d.status));
  const onlineCount = departments.filter(d => isConnected(d.status)).length;

  const toggleHead = (id: string) => {
    setExpandedHeads(prev => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6 pb-16 fade-in select-none">

      <div className="border-b border-[var(--color-border)] pb-3">
        <h2 className="text-xl font-semibold text-[var(--color-text)] tracking-tight flex items-center gap-2">
          <Activity className="size-5 text-[var(--color-accent)]" />
          AI Command Flow
        </h2>
        <p className="text-xs text-[var(--color-text-secondary)] mt-1">
          Real-time hierarchical visualization of agent communication and status
        </p>
      </div>

      {/* ── Master Orchestrator ── */}
      {orchestrator && (
        <div className="solid-card rounded-xl p-5 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-amber-50/30 to-transparent dark:from-amber-950/10 to-transparent pointer-events-none" />

          <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="size-16 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center text-3xl shrink-0">
              <Crown className="size-7 text-amber-600 dark:text-amber-400" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-lg font-bold text-[var(--color-text)]">{orchestrator.name}</span>
                <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400 uppercase tracking-widest">
                  Master Orchestrator
                </span>
                <span className="text-[10px] font-mono text-[var(--color-muted)] bg-[var(--color-bg)] border border-[var(--color-border)] px-1.5 py-0.5 rounded">
                  {orchestrator.model}
                </span>
                <span className="text-[10px] font-mono text-[var(--color-muted)]">L{orchestrator.autonomyLevel}</span>
              </div>

              <p className="text-xs text-[var(--color-text-secondary)] mt-1 leading-relaxed">{orchestrator.role}</p>

              <div className="flex items-center gap-4 mt-2.5 text-[10px] font-mono text-[var(--color-muted)] flex-wrap">
                <span className="flex items-center gap-1.5">
                  <span className={`size-2 rounded-full ${statusDot(orchestrator.status)}`} />
                  {orchestrator.status}
                </span>
                <span className="flex items-center gap-1">
                  <Activity className="size-3" />
                  {orchestrator.currentTask}
                </span>
                {orchestrator.lastActionTime && (
                  <span className="flex items-center gap-1">
                    <Clock className="size-3" />
                    {orchestrator.lastActionTime}
                  </span>
                )}
              </div>
            </div>

            <button
              onClick={() => onOpenDetail(orchestrator)}
              className="shrink-0 text-[10px] font-mono font-bold px-3 py-1.5 border border-[var(--color-border)] rounded-lg text-[var(--color-accent)] hover:bg-[var(--color-accent-bg)] transition-colors"
            >
              View Details →
            </button>
          </div>

          {/* Connection legend */}
          <div className="mt-4 pt-4 border-t border-[var(--color-border)]">
            <div className="flex items-center justify-center gap-6 text-[9px] font-mono text-[var(--color-muted)] uppercase tracking-widest">
              <span className="flex items-center gap-1">
                <ArrowDown className="size-3" />
                Commands
              </span>
              <span>●</span>
              <span className="flex items-center gap-1">
                <ArrowDown className="size-3 rotate-180" />
                Reports
              </span>
            </div>
            <div className="flex justify-between mt-2 px-2">
              {heads.map(head => (
                <div key={head.id} className="flex flex-col items-center gap-1">
                  <div
                    className={`h-5 w-px bg-gradient-to-b from-transparent to-transparent ${
                      isConnected(head.status)
                        ? 'bg-[var(--color-accent)]/40'
                        : 'bg-[var(--color-border)]'
                    }`}
                  />
                  <span className={`size-1.5 rounded-full ${isConnected(head.status) ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-muted)]'}`} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Connection Status banner ── */}
      {!anyOnline ? (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--color-warning-bg)] border border-[var(--color-warning)]/20 text-[10px] font-mono text-[var(--color-warning)]">
          <WifiOff className="size-3.5 shrink-0" />
          <span>All agents offline. Configure API keys to activate the command flow.</span>
          <RefreshCw className="size-3 ml-auto animate-spin" />
        </div>
      ) : (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--color-accent-bg)] border border-[var(--color-accent)]/20 text-[10px] font-mono text-[var(--color-accent)]">
          <Wifi className="size-3.5 shrink-0" />
          <span>{onlineCount} agents online · Command flow active</span>
          <span className="ml-auto flex items-center gap-1">
            <span className="size-1.5 rounded-full bg-[var(--color-accent)] animate-pulse" />
            Live
          </span>
        </div>
      )}

      {/* ── Department Heads Grid ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {heads.map(head => {
          const workers = workersByHead[head.id] || [];
          const deptId = head.departmentId || '';
          const accentVar = `var(${DEPT_ACCENTS[deptId] || '--color-accent'})`;
          const recentLogs = logByDept[deptId] || [];
          const connected = isConnected(head.status);
          const isExpanded = expandedHeads[head.id] !== false;

          return (
            <div
              key={head.id}
              className="solid-card rounded-xl overflow-hidden flex flex-col transition-all"
              style={{
                borderColor: connected ? `${accentVar}30` : undefined,
              }}
            >
              {/* Head Card Header */}
              <button
                onClick={() => onOpenDetail(head)}
                className="p-3.5 border-b border-[var(--color-border)] text-left hover:bg-[var(--color-accent-bg)]/10 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="size-9 rounded-lg flex items-center justify-center shrink-0 text-sm border"
                    style={{
                      backgroundColor: `${accentVar}10`,
                      borderColor: `${accentVar}25`,
                      color: accentVar,
                    }}
                  >
                    {DEPT_ICONS[deptId] || <Cpu className="size-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-[var(--color-text)] truncate">{head.name}</span>
                      <span className={`size-1.5 rounded-full shrink-0 ${statusDot(head.status)}`} />
                    </div>
                    <span className="text-[9px] font-mono text-[var(--color-muted)] block truncate">
                      {DEPT_LABELS[deptId] || deptId}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 mt-2 text-[9px] font-mono text-[var(--color-muted)]">
                  <span className="border border-[var(--color-border)] px-1 rounded bg-[var(--color-bg)] truncate max-w-[80px]">{head.model}</span>
                  <span>L{head.autonomyLevel}</span>
                  <span className="ml-auto text-[var(--color-accent)] flex items-center gap-1">
                    <Users className="size-2.5" /> {workers.length}
                  </span>
                </div>
              </button>

              {/* Workers List */}
              <div className="flex-1 min-h-0">
                {workers.length === 0 ? (
                  <div className="text-center py-6 text-[9px] font-mono text-[var(--color-muted)]">
                    No workers assigned
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--color-border-light)]">
                    {(isExpanded ? workers : workers.slice(0, 3)).map(worker => (
                      <button
                        key={worker.id}
                        onClick={() => onOpenDetail(worker)}
                        className="w-full flex items-center gap-2 px-3.5 py-1.5 hover:bg-[var(--color-accent-bg)]/10 transition-colors text-left cursor-pointer"
                      >
                        <span className="text-sm shrink-0">{worker.icon}</span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-medium text-[var(--color-text)] truncate">{worker.name}</span>
                            <span className={`size-1 rounded-full shrink-0 ${statusDot(worker.status)}`} />
                          </div>
                          <span className="text-[8px] font-mono text-[var(--color-muted)] block truncate">
                            {worker.role}
                          </span>
                        </div>
                        <span className="text-[8px] font-mono text-[var(--color-muted)] shrink-0">{worker.model}</span>
                      </button>
                    ))}
                  </div>
                )}

                {workers.length > 3 && (
                  <button
                    onClick={() => toggleHead(head.id)}
                    className="w-full flex items-center justify-center gap-1 py-1.5 text-[9px] font-mono text-[var(--color-muted)] hover:bg-[var(--color-bg)] transition-colors border-t border-[var(--color-border-light)]"
                  >
                    {isExpanded ? (
                      <>Show less <ChevronDown className="size-3" /></>
                    ) : (
                      <>{workers.length - 3} more workers <ChevronRight className="size-3" /></>
                    )}
                  </button>
                )}
              </div>

              {/* Recent Log */}
              <div className="border-t border-[var(--color-border)] px-3.5 py-2 min-h-[44px]">
                <span className="text-[8px] font-mono font-bold text-[var(--color-muted)] uppercase tracking-widest">Recent</span>
                {recentLogs.length > 0 ? (
                  <div className="mt-0.5 space-y-0.5">
                    {recentLogs.map((log, i) => (
                      <div key={i} className="text-[9px] font-mono text-[var(--color-text-secondary)] truncate leading-relaxed">
                        <span className="text-[var(--color-muted)]">[{log.timestamp}]</span> {log.message}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[9px] font-mono text-[var(--color-muted)] mt-0.5 italic">
                    No recent activity
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Communication Legend ── */}
      <div className="solid-card rounded-xl p-4">
        <h3 className="font-heading font-bold text-[var(--color-text)] text-xs mb-3 uppercase tracking-wider flex items-center gap-1.5">
          <Zap className="size-3.5 text-[var(--color-accent)]" />
          Communication Flow
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[10px] font-mono text-[var(--color-text-secondary)]">
          <div className="flex items-start gap-2">
            <span className="size-2 rounded-full bg-[var(--color-accent)] shrink-0 mt-0.5" />
            <span>Orchestrator → Head: strategy commands, budget allocation, priority routing</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="size-2 rounded-full bg-[var(--color-secondary)] shrink-0 mt-0.5" />
            <span>Head → Workers: task delegation, model assignment, context handoff</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="size-2 rounded-full bg-[var(--color-warning)] shrink-0 mt-0.5" />
            <span>Workers → Head: status reports, task completion, escalation triggers</span>
          </div>
          <div className="flex items-start gap-2">
            <span className="size-2 rounded-full bg-[var(--color-success)] shrink-0 mt-0.5" />
            <span>Heads → Orchestrator: aggregated KPIs, cross-dept coordination, risk alerts</span>
          </div>
        </div>
      </div>

    </div>
  );
}
