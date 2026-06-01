import * as React from 'react';
import {
  DollarSign, Cpu, CheckSquare,
  TrendingUp, ChevronDown, ChevronUp, Check, X, CreditCard
} from 'lucide-react';
import { Department, LiveLog, Approval } from '../types';

interface MissionControlProps {
  departments: Department[];
  approvals: Approval[];
  liveLogs: LiveLog[];
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onOpenDeptDetail: (deptId: string) => void;
}

function CountUp({ end, decimals = 0, suffix = '', prefix = '' }: { end: number; decimals?: number; suffix?: string; prefix?: string }) {
  const [val, setVal] = React.useState(0);

  React.useEffect(() => {
    let startTimestamp: number | null = null;
    const duration = 1200;

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      const easeProgress = 1 - Math.pow(1 - progress, 3);
      setVal(easeProgress * end);

      if (progress < 1) {
        window.requestAnimationFrame(step);
      }
    };

    window.requestAnimationFrame(step);
  }, [end]);

  return (
    <span className="font-mono">
      {prefix}
      {val.toFixed(decimals).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}
      {suffix}
    </span>
  );
}

export function MissionControl({
  departments,
  approvals,
  liveLogs,
  onApprove,
  onReject,
  onOpenDeptDetail
}: MissionControlProps) {
  const [activeLogFilter, setActiveLogFilter] = React.useState<'ALL' | 'APPROVAL' | 'ERROR' | 'SECURITY' | 'COST'>('ALL');
  const [expandedApprovalId, setExpandedApprovalId] = React.useState<string | null>(null);

  const totalSpend = departments.reduce((acc, d) => acc + d.costToday, 0);
  const totalCostLimit = departments.reduce((acc, d) => acc + d.dailyBudget, 0);
  const costPercentage = Math.round((totalSpend / totalCostLimit) * 100);

  const degradedCount = departments.filter(d => d.status === 'degraded' || d.status === 'error').length;
  const activeCount = departments.filter(d => d.status === 'active').length;
  const offlineCount = departments.filter(d => d.status === 'offline').length;
  const priorityApprovalCount = approvals.filter(a => a.risk === 'HIGH').length;
  const isConnected = activeCount > 0;

  const filteredLogs = React.useMemo(() => {
    if (activeLogFilter === 'ALL') return liveLogs;
    return liveLogs.filter(log => {
      if (activeLogFilter === 'APPROVAL') return log.type === 'approval';
      if (activeLogFilter === 'ERROR') return log.type === 'error' || log.type === 'warning';
      if (activeLogFilter === 'SECURITY') return log.type === 'security';
      if (activeLogFilter === 'COST') return log.type === 'cost';
      return true;
    });
  }, [liveLogs, activeLogFilter]);

  const systemHealthLayers = React.useMemo(() => {
    const relevant = departments.filter(d => d.tier === 'orchestrator' || d.tier === 'head');
    if (relevant.length === 0) {
      return departments.slice(0, 5).map(d => ({
        name: d.name,
        health: d.status === 'active' ? 100 : d.status === 'degraded' ? 60 : 0,
        status: d.status === 'active' ? 'Online' : d.status === 'degraded' ? 'Degraded' : d.status === 'paused' ? 'Paused' : 'Offline',
        deptId: d.id
      }));
    }
    return relevant.slice(0, 6).map(d => ({
      name: d.tier === 'orchestrator' ? '👑 ' + d.name : d.name,
      health: d.status === 'active' ? 100 : d.status === 'degraded' ? 60 : 0,
      status: d.status === 'active' ? 'Online' : d.status === 'degraded' ? 'Degraded' : d.status === 'paused' ? 'Paused' : 'Offline',
      deptId: d.id
    }));
  }, [departments]);

  return (
    <div className="space-y-6 fade-in pb-16">

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 overflow-x-auto pb-2 scrollbar-none snap-x">
        <div className="solid-card p-4 rounded min-w-[155px] snap-start flex flex-col justify-between h-[105px]">
          <div>
            <div className="text-[10px] font-heading font-medium tracking-widest text-[var(--color-accent)] uppercase flex items-center gap-1">
              <TrendingUp className="size-3" />
              <span>Total Revenue (MTD)</span>
            </div>
            <div className="text-2xl font-mono text-[var(--color-text)] leading-tight mt-1.5 font-bold">
              <CountUp end={0} prefix="$" />
            </div>
          </div>
          <p className="text-[10px] text-[var(--color-muted)] font-heading mt-1 flex items-center gap-0.5">
            <span>Awaiting data</span>
          </p>
        </div>

        <div className="solid-card p-4 rounded min-w-[155px] snap-start flex flex-col justify-between h-[105px]">
          <div>
            <div className="text-[10px] font-heading font-medium tracking-widest text-[var(--color-secondary)] uppercase flex items-center gap-1">
              <DollarSign className="size-3" />
              <span>MRR</span>
            </div>
            <div className="text-2xl font-mono text-[var(--color-text)] leading-tight mt-1.5 font-bold">
              <CountUp end={0} prefix="$" />
            </div>
          </div>
          <p className="text-[10px] text-[var(--color-muted)] font-heading mt-1">
            0 active clients
          </p>
        </div>

        <div className="solid-card p-4 rounded min-w-[155px] snap-start flex flex-col justify-between h-[105px]">
          <div>
            <div className="text-[10px] font-heading font-medium tracking-widest text-[var(--color-warning)] uppercase flex items-center gap-1">
              <CreditCard className="size-3" />
              <span>API Costs Today</span>
            </div>
            <div className="text-2xl font-mono text-[var(--color-text)] leading-tight mt-1.5 font-bold">
              <CountUp end={totalSpend} prefix="$" decimals={2} />
            </div>
          </div>
          <p className="text-[10px] text-[var(--color-muted)] font-heading mt-1 flex justify-between">
            <span>Budget: ${totalCostLimit}/d</span>
            <span className="text-[var(--color-warning)]">{costPercentage}% used</span>
          </p>
        </div>

        <div className="solid-card p-4 rounded min-w-[155px] snap-start flex flex-col justify-between h-[105px]">
          <div>
            <div className="text-[10px] font-heading font-medium tracking-widest text-[var(--color-accent)] uppercase flex items-center gap-1">
              <Cpu className="size-3" />
              <span>Active Agents</span>
            </div>
            <div className="text-2xl font-mono text-[var(--color-text)] leading-tight mt-1.5 font-bold">
              <CountUp end={activeCount} />/{departments.length}
            </div>
          </div>
          <p className="text-[10px] text-[var(--color-muted)] font-heading mt-1">
            <span className={degradedCount > 0 ? 'text-[var(--color-warning)]' : 'text-[var(--color-muted)]'}>
              {degradedCount} degraded
            </span> · {offlineCount} offline
          </p>
        </div>

        <div className="solid-card p-4 rounded min-w-[155px] snap-start flex flex-col justify-between h-[105px]">
          <div>
            <div className="text-[10px] font-heading font-medium tracking-widest text-[var(--color-danger)] uppercase flex items-center gap-1">
              <CheckSquare className="size-3" />
              <span>Open Approvals</span>
            </div>
            <div className="text-2xl font-mono text-[var(--color-text)] leading-tight mt-1.5 font-bold">
              <CountUp end={approvals.length} />
            </div>
          </div>
          <p className={`text-[10px] font-heading mt-1 ${priorityApprovalCount > 0 ? 'text-[var(--color-danger)]' : 'text-[var(--color-muted)]'}`}>
            {priorityApprovalCount} high risk
          </p>
        </div>

      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

        <div className="solid-card p-5 rounded lg:col-span-3 flex flex-col h-[520px] justify-between relative overflow-hidden">
          <div>
            <div className="sm:flex items-center justify-between border-b border-[var(--color-border)] pb-3 mb-4 gap-3 space-y-2 sm:space-y-0">
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full bg-[var(--color-accent)]" />
                <h3 className="font-heading font-bold text-[var(--color-text)] tracking-wider text-sm">
                  Live Activity Feed
                </h3>
              </div>

              <div className="flex flex-wrap gap-1">
                {(['ALL', 'APPROVAL', 'ERROR', 'SECURITY', 'COST'] as const).map((tag) => (
                  <button
                    key={tag}
                    onClick={() => setActiveLogFilter(tag)}
                    className={`text-[10px] font-mono px-2 py-0.5 rounded border transition-colors ${
                      activeLogFilter === tag
                        ? 'bg-[var(--color-accent-bg)] border-[var(--color-accent)] text-[var(--color-accent)]'
                        : 'border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text-secondary)]'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            <div className="font-mono text-xs space-y-2.5 h-[390px] overflow-y-auto pr-1">
              {filteredLogs.length === 0 ? (
                <div className="text-[var(--color-muted)] text-center py-20 font-heading">
                  No activity in this filter
                </div>
              ) : (
                filteredLogs.map((log, idx) => (
                  <div
                    key={`${log.timestamp}-${idx}`}
                    className="flex items-start gap-2.5 border-b border-[var(--color-border-light)] pb-1.5 text-[var(--color-text-secondary)] leading-tight"
                  >
                    <span className="text-[var(--color-muted)] shrink-0 font-bold">[{log.timestamp}]</span>

                    <button
                      type="button"
                      onClick={() => {
                        const matchedDept = departments.find(d => d.name.toLowerCase().includes(log.department.toLowerCase()) || log.department.toLowerCase().includes(d.name.toLowerCase()));
                        if (matchedDept) onOpenDeptDetail(matchedDept.id);
                      }}
                      className="text-left font-bold cursor-pointer hover:underline uppercase shrink-0"
                      style={{
                        color:
                          log.color === 'rose' ? 'var(--color-danger)' :
                          log.color === 'violet' ? 'var(--color-secondary)' :
                          log.color === 'amber' ? 'var(--color-warning)' :
                          log.color === 'teal' ? 'var(--color-accent)' : 'var(--color-muted)'
                      }}
                    >
                      {log.department}
                    </button>

                    <span className="text-[var(--color-muted)] shrink-0">&rarr;</span>

                    <span className="text-[var(--color-text)] break-words">{log.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="border-t border-[var(--color-border)] pt-3 text-[10px] text-[var(--color-muted)] font-mono flex justify-between items-center">
            <span>Real-time pipeline</span>
            {isConnected ? (
              <span className="text-[var(--color-accent)]">● Live</span>
            ) : (
              <span className="text-[var(--color-warning)]">● Offline · Awaiting API Keys</span>
            )}
          </div>
        </div>

        <div className="solid-card p-5 rounded lg:col-span-2 flex flex-col h-[520px] justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3 mb-4">
              <h3 className="font-heading font-bold text-[var(--color-danger)] tracking-wider text-sm flex items-center gap-1.5">
                <CheckSquare className="size-4" /> Pending Decisions ({approvals.length})
              </h3>
              <span className="text-[10px] font-mono text-[var(--color-muted)] uppercase">requires authorization</span>
            </div>

            <div className="space-y-3.5 max-h-[410px] overflow-y-auto pr-1">
              {approvals.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-24 text-[var(--color-muted)] font-heading">
                  <span className="text-3xl mb-2">✓</span>
                  <span className="tracking-widest uppercase text-xs font-bold text-[var(--color-success)]">All Queues Empty</span>
                  <span className="text-[10px] mt-1 text-[var(--color-muted)]">No pending decisions.</span>
                </div>
              ) : (
                approvals.map((appr) => {
                  const isExpanded = expandedApprovalId === appr.id;
                  const riskColor =
                    appr.risk === 'HIGH' ? 'text-[var(--color-danger)] border-[var(--color-danger)]/30 bg-[var(--color-danger-bg)]' :
                    appr.risk === 'MEDIUM' ? 'text-[var(--color-warning)] border-[var(--color-warning)]/20 bg-[var(--color-warning-bg)]' :
                    'text-[var(--color-accent)] border-[var(--color-accent)]/20 bg-[var(--color-accent-bg)]';

                  return (
                    <div
                      key={appr.id}
                      className="border border-[var(--color-border)] rounded p-3.5 bg-[var(--color-surface-solid)] space-y-3 transition-colors hover:border-[var(--color-accent)]/30"
                    >
                      <div className="flex items-center justify-between">
                        <span className="bg-[var(--color-accent-bg)] text-[var(--color-accent)] text-[9px] font-mono font-bold px-2 py-0.5 rounded tracking-widest">
                          {appr.department}
                        </span>

                        <span className={`text-[9px] font-mono px-2 py-0.5 rounded border tracking-widest font-bold ${riskColor}`}>
                          {appr.risk} RISK
                        </span>
                      </div>

                      <div>
                        <h4 className="font-heading font-bold text-sm text-[var(--color-text)]">
                          {appr.action}
                        </h4>
                        <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed mt-1">
                          {appr.summary}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 bg-[var(--color-bg)] border border-[var(--color-border)] p-2 rounded text-[10px] font-mono text-[var(--color-muted)]">
                        <div>
                          <span>Cost:</span>
                          <span className="block text-[var(--color-text)] font-bold mt-0.5">{appr.costImpact}</span>
                        </div>
                        <div>
                          <span>Confidence:</span>
                          <span className="block text-[var(--color-accent)] font-bold mt-0.5">{appr.confidence}%</span>
                        </div>
                        <div>
                          <span>Details:</span>
                          <button
                            type="button"
                            onClick={() => setExpandedApprovalId(isExpanded ? null : appr.id)}
                            className="block text-[var(--color-secondary)] font-bold underline hover:text-[var(--color-text)] p-0 text-left mt-0.5 focus:outline-none"
                          >
                            {isExpanded ? 'Hide' : 'View'}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="text-xs space-y-2 border-t border-[var(--color-border)] pt-3 text-[var(--color-text-secondary)] animate-fadeIn leading-relaxed">
                          <div>
                            <span className="font-bold text-[var(--color-text)]">AI Reasoning:</span> {appr.details}
                          </div>
                          <div>
                            <span className="font-bold text-[var(--color-text)]">Risk Factors:</span> {appr.risks}
                          </div>
                          <div>
                            <span className="font-bold text-[var(--color-text)]">Alternatives:</span> {appr.alternatives}
                          </div>
                          <div>
                            <span className="font-bold text-[var(--color-text)]">Rollback Plan:</span> <span className="text-[var(--color-danger)]">{appr.rollbackPlan}</span>
                          </div>
                        </div>
                      )}

                      <div className="flex gap-2.5 pt-1.5">
                        <button
                          onClick={() => onReject(appr.id)}
                          className="flex-1 flex items-center justify-center gap-1 text-xs border border-[var(--color-danger)]/30 hover:border-[var(--color-danger)] bg-transparent text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)] py-1.5 rounded transition-all font-heading font-medium tracking-wider"
                        >
                          <X className="size-3.5" /> Reject
                        </button>
                        <button
                          onClick={() => onApprove(appr.id)}
                          className="flex-1 flex items-center justify-center gap-1 text-xs bg-[var(--color-accent)] hover:bg-[var(--color-accent)]/80 text-white dark:text-[#141210] py-1.5 rounded transition-all font-heading font-bold tracking-wider"
                        >
                          <Check className="size-3.5" /> Approve
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="text-[10px] text-[var(--color-muted)] font-mono text-center border-t border-[var(--color-border)] pt-2.5 mt-2">
            Approval queue secured
          </div>
        </div>

      </div>

      <div className="solid-card p-5 rounded">
        <h3 className="font-heading font-bold text-[var(--color-text)] tracking-wider text-sm mb-4 uppercase">
          System Health Overview
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {systemHealthLayers.length === 0 ? (
            <div className="md:col-span-5 text-center py-12 text-[var(--color-muted)] font-heading text-xs">
              No agents deployed. Add an agent to see health status.
            </div>
          ) : systemHealthLayers.map((sys) => {
            const isDegraded = sys.health < 80;
            const healthColor =
              sys.health === 100 ? 'text-[var(--color-success)]' :
              isDegraded ? 'text-[var(--color-warning)]' : 'text-[var(--color-accent)]';

            const segmentCount = 20;
            const activeSegments = Math.round((sys.health / 100) * segmentCount);
            const blockString = '█'.repeat(activeSegments) + '░'.repeat(segmentCount - activeSegments);

            return (
              <button
                key={sys.name}
                onClick={() => onOpenDeptDetail(sys.deptId)}
                className="flex flex-col text-left p-3.5 border border-[var(--color-border)] rounded bg-[var(--color-bg)] hover:border-[var(--color-accent)]/30 transition-colors focus:outline-none"
              >
                <div className="flex items-center justify-between text-[10px] font-mono text-[var(--color-muted)]">
                  <span className="font-bold tracking-wider">{sys.name}</span>
                  <span className={`font-bold ${healthColor}`}>{sys.status}</span>
                </div>

                <span className="font-mono text-sm tracking-wider leading-none mt-2 text-[var(--color-border)] select-none">
                  <span className={healthColor}>{blockString.slice(0, activeSegments)}</span>
                  <span>{blockString.slice(activeSegments)}</span>
                </span>

                <div className="flex items-center justify-between text-xs mt-3.5 font-heading">
                  <span className="text-[var(--color-muted)] font-medium font-mono text-[10px]">{sys.health}% healthy</span>
                  <span className="text-[var(--color-accent)] text-[9px] font-bold border border-[var(--color-accent)]/20 px-1 font-mono rounded bg-[var(--color-accent-bg)]">
                    View →
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

    </div>
  );
}
