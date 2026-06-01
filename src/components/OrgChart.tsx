import * as React from 'react';
import { Department } from '../types';
import { Crown, Users, ChevronDown, ChevronRight, Shield, Activity } from 'lucide-react';

interface OrgChartProps {
  departments: Department[];
  onOpenDetail: (dept: Department) => void;
}

const DEPT_CONFIG: Record<string, { name: string; icon: string; color: string }> = {
  'exec-ops': { name: 'Executive & Financial Operations', icon: '🏢', color: 'teal' },
  'sec-risk': { name: 'Security, Risk & Compliance', icon: '🛡️', color: 'rose' },
  'engineering': { name: 'Core Engineering & Product Delivery', icon: '⚙️', color: 'violet' },
  'marketing': { name: 'Marketing, Growth & Analytics', icon: '📈', color: 'amber' },
  'sales': { name: 'Sales, Intelligence & Support', icon: '🤝', color: 'emerald' },
};

export function OrgChart({ departments, onOpenDetail }: OrgChartProps) {
  const [expandedDepts, setExpandedDepts] = React.useState<Record<string, boolean>>({
    'exec-ops': true, 'sec-risk': true, 'engineering': true, 'marketing': true, 'sales': true,
  });

  const orchestor = departments.find(d => d.tier === 'orchestrator');
  const heads = departments.filter(d => d.tier === 'head');

  const toggleDept = (id: string) => setExpandedDepts(prev => ({ ...prev, [id]: !prev[id] }));

  const healthColor = (status: string) => {
    if (status === 'active') return 'text-[var(--color-success)]';
    if (status === 'degraded') return 'text-[var(--color-warning)]';
    if (status === 'paused') return 'text-[var(--color-muted)]';
    if (status === 'offline') return 'text-[var(--color-muted)]';
    return 'text-[var(--color-danger)]';
  };

  const healthDot = (status: string) => {
    if (status === 'active') return 'bg-[var(--color-success)]';
    if (status === 'degraded') return 'bg-[var(--color-warning)]';
    if (status === 'paused') return 'bg-[var(--color-muted)]';
    if (status === 'offline') return 'bg-[var(--color-muted)]';
    return 'bg-[var(--color-danger)]';
  };

  return (
    <div className="space-y-6 pb-16">
      <div className="border-b border-[var(--color-border)] pb-3">
        <h2 className="text-xl font-semibold text-[var(--color-text)] tracking-tight flex items-center gap-2">
          <Users className="size-5" /> AI Organization
        </h2>
        <p className="text-xs text-[var(--color-muted)] mt-1">
          {departments.length} AI entities · {heads.length} departments · 1 Master Orchestrator
        </p>
      </div>

      {/* Master Orchestrator */}
      {orchestor && (
        <div
          onClick={() => onOpenDetail(orchestor)}
          className="solid-card rounded-xl p-5 border-l-4 border-l-amber-500 hover:bg-[var(--color-accent-bg)]/30 cursor-pointer transition-all"
        >
          <div className="flex items-center gap-4">
            <div className="size-14 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center text-2xl shrink-0">
              <Crown className="size-6 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-base font-bold text-[var(--color-text)]">{orchestor.name}</span>
                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400 uppercase tracking-widest">Orchestrator</span>
              </div>
              <p className="text-xs text-[var(--color-text-secondary)] mt-1 leading-relaxed line-clamp-2">{orchestor.role}</p>
              <div className="flex items-center gap-3 mt-2 text-[10px] font-mono text-[var(--color-muted)]">
                <span className="flex items-center gap-1"><Activity className="size-3" /> {orchestor.currentTask}</span>
                <span className="flex items-center gap-1"><span className={`size-1.5 rounded-full ${healthDot(orchestor.status)}`} /> {orchestor.status}</span>
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-lg font-bold text-[var(--color-text)] font-mono">{orchestor.metrics[2]?.value || '99.9%'}</div>
              <div className="text-[9px] text-[var(--color-muted)] font-mono">Uptime</div>
            </div>
          </div>
        </div>
      )}

      {/* Communication Arrow */}
      <div className="flex justify-center text-[var(--color-muted)]">
        <div className="flex flex-col items-center gap-0.5">
          <span className="text-[9px] font-mono font-bold text-[var(--color-accent)] uppercase tracking-widest">Communication Chain</span>
          <ChevronDown className="size-4" />
          <div className="w-px h-4 bg-[var(--color-border)]" />
        </div>
      </div>

      {/* Department Heads Row */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        {heads.map(head => {
          const workers = departments.filter(d => d.departmentHeadId === head.id);
          const deptCfg = DEPT_CONFIG[head.departmentId || ''];
          return (
            <div key={head.id} className="solid-card rounded-xl overflow-hidden">
              <div
                onClick={() => onOpenDetail(head)}
                className="p-3 border-b border-[var(--color-border)] cursor-pointer hover:bg-[var(--color-accent-bg)]/20 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span className="text-lg">{deptCfg?.icon || '📁'}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-[var(--color-text)] truncate">{head.name}</span>
                      <span className={`size-1.5 rounded-full ${healthDot(head.status)}`} />
                    </div>
                    <span className="text-[9px] text-[var(--color-muted)] font-mono block truncate">{deptCfg?.name || ''}</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => toggleDept(head.departmentId || '')}
                className="w-full flex items-center justify-between px-3 py-1.5 text-[9px] font-mono text-[var(--color-muted)] hover:bg-[var(--color-bg)] transition-colors"
              >
                <span>{workers.length} agents</span>
                {expandedDepts[head.departmentId || ''] ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
              </button>

              {expandedDepts[head.departmentId || ''] && (
                <div className="divide-y divide-[var(--color-border-light)]">
                  {workers.map(worker => (
                    <div
                      key={worker.id}
                      onClick={() => onOpenDetail(worker)}
                      className="flex items-center gap-2 px-3 py-2 hover:bg-[var(--color-accent-bg)]/10 cursor-pointer transition-colors"
                    >
                      <span className="text-sm shrink-0">{worker.icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-medium text-[var(--color-text)] truncate">{worker.name}</span>
                          <span className={`size-1 rounded-full ${healthDot(worker.status)}`} />
                        </div>
                        <span className="text-[9px] text-[var(--color-muted)] font-mono block truncate">{worker.model}</span>
                      </div>
                      <span className="text-[9px] font-mono text-[var(--color-muted)]">L{worker.autonomyLevel}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Communication Flow Footer */}
      <div className="solid-card rounded-xl p-4 border border-[var(--color-border)]">
        <h4 className="text-[10px] font-mono font-bold text-[var(--color-muted)] uppercase tracking-widest mb-3">Communication Rules</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[10px] font-mono">
          <div className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded p-2.5">
            <span className="text-[var(--color-accent)] font-bold block">Worker → Head</span>
            <span className="text-[var(--color-muted)]">All escalations routed through department head</span>
          </div>
          <div className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded p-2.5">
            <span className="text-[var(--color-warning)] font-bold block">Head → Orchestrator</span>
            <span className="text-[var(--color-muted)]">Cross-dept escalations and daily summaries</span>
          </div>
          <div className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded p-2.5">
            <span className="text-[var(--color-danger)] font-bold block">Founder Contact</span>
            <span className="text-[var(--color-muted)]">Orchestrator only — daily briefing + urgent alerts</span>
          </div>
          <div className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded p-2.5">
            <span className="text-[var(--color-secondary)] font-bold block">Override Authority</span>
            <span className="text-[var(--color-muted)]">SecRisk Head — L3 override across all departments</span>
          </div>
        </div>
      </div>
    </div>
  );
}