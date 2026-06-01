import * as React from 'react';
import { Search, Grid, List, Plus, Settings, AlertCircle, Play, Pause, Trash2, Clock, Check, RefreshCw, Layers } from 'lucide-react';
import { Department } from '../types';

interface AllDepartmentsProps {
  departments: Department[];
  onOpenAddModal: () => void;
  onPauseToggle: (id: string) => void;
  onKillToggle: (id: string) => void;
  onOpenDetailModal: (dept: Department) => void;
}

export function AllDepartments({
  departments,
  onOpenAddModal,
  onPauseToggle,
  onKillToggle,
  onOpenDetailModal
}: AllDepartmentsProps) {
  const [searchTerm, setSearchTerm] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | 'ACTIVE' | 'PAUSED' | 'ERROR'>('ALL');
  const [viewMode, setViewMode] = React.useState<'GRID' | 'LIST' | 'GROUP'>('GROUP');

  const filteredDepartments = React.useMemo(() => {
    return departments.filter(dept => {
      const matchesSearch = dept.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            dept.role.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            dept.model.toLowerCase().includes(searchTerm.toLowerCase());

      const status = dept.status;
      if (statusFilter === 'ALL') return matchesSearch;
      if (statusFilter === 'ACTIVE') return matchesSearch && (status === 'active' || status === 'degraded');
      if (statusFilter === 'PAUSED') return matchesSearch && status === 'paused';
      if (statusFilter === 'ERROR') return matchesSearch && (status === 'error' || status === 'degraded');
      return matchesSearch;
    });
  }, [departments, searchTerm, statusFilter]);

  const getStatusBadge = (dept: Department) => {
    const status = dept.status;
    if (status === 'paused') {
      return (
        <span className="bg-[var(--color-warning-bg)] border border-[var(--color-warning)]/40 text-[var(--color-warning)] text-[10px] uppercase font-mono font-bold px-2 py-0.5 rounded">
          Paused
        </span>
      );
    }
    if (status === 'killed') {
      return (
        <span className="bg-[var(--color-danger-bg)] border border-[var(--color-danger)]/40 text-[var(--color-danger)] text-[10px] uppercase font-mono font-bold px-2 py-0.5 rounded">
          Offline
        </span>
      );
    }
    if (status === 'degraded') {
      return (
        <span className="bg-[var(--color-warning-bg)] border border-[var(--color-warning)]/40 text-[var(--color-warning)] text-[10px] uppercase font-mono font-bold px-2 py-0.5 rounded flex items-center gap-1.5">
          <span className="size-1 bg-[var(--color-warning)] rounded-full" />
          Degraded
        </span>
      );
    }
    return (
      <span className="bg-[var(--color-accent-bg)] border border-[var(--color-accent)]/40 text-[var(--color-accent)] text-[10px] uppercase font-mono font-bold px-2 py-0.5 rounded flex items-center gap-1.5">
        <span className="size-1.5 bg-[var(--color-accent)] rounded-full" />
        Active
      </span>
    );
  };

  return (
    <div className="space-y-6 fade-in pb-16">

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--color-border)] pb-4">

        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 size-4 text-[var(--color-muted)]" />
          <input
            type="text"
            placeholder="Search agents, roles, models..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[var(--color-surface-solid)] border border-[var(--color-border)] focus:border-[var(--color-accent)]/50 outline-none rounded pl-9 pr-4 py-2 text-sm text-[var(--color-text)] transition-all font-heading"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">

          <div className="flex bg-[var(--color-surface-solid)] rounded border border-[var(--color-border)] p-0.5">
            {(['ALL', 'ACTIVE', 'PAUSED', 'ERROR'] as const).map(f => (
              <button
                key={f}
                onClick={() => setStatusFilter(f)}
                className={`text-[10px] sm:text-xs font-mono px-3 py-1 rounded transition-colors ${
                  statusFilter === f 
                    ? 'bg-[var(--color-accent-bg)] text-[var(--color-accent)]' 
                    : 'text-[var(--color-muted)] hover:text-[var(--color-text-secondary)]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="flex bg-[var(--color-surface-solid)] rounded border border-[var(--color-border)] p-0.5">
            <button
              onClick={() => setViewMode('GROUP')}
              className={`p-1 rounded ${viewMode === 'GROUP' ? 'text-[var(--color-accent)] bg-[var(--color-accent-bg)]' : 'text-[var(--color-muted)]'}`}
              title="Department View"
            >
              <Layers className="size-4" />
            </button>
            <button
              onClick={() => setViewMode('GRID')}
              className={`p-1 rounded ${viewMode === 'GRID' ? 'text-[var(--color-accent)] bg-[var(--color-accent-bg)]' : 'text-[var(--color-muted)]'}`}
              title="Grid"
            >
              <Grid className="size-4" />
            </button>
            <button
              onClick={() => setViewMode('LIST')}
              className={`p-1 rounded ${viewMode === 'LIST' ? 'text-[var(--color-accent)] bg-[var(--color-accent-bg)]' : 'text-[var(--color-muted)]'}`}
              title="List"
            >
              <List className="size-4" />
            </button>
          </div>

          <button
            onClick={onOpenAddModal}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-[var(--color-accent)] hover:bg-[var(--color-accent)]/80 text-white dark:text-[#141210] font-bold font-heading text-xs rounded transition-all"
          >
            <Plus className="size-3.5" /> Add Agent
          </button>

        </div>
      </div>

      {filteredDepartments.length === 0 ? (
        <div className="flex flex-col items-center justify-center text-center py-20 border border-dashed border-[var(--color-border)] rounded bg-[var(--color-surface-solid)]/30">
          <AlertCircle className="size-8 text-[var(--color-warning)] mb-2" />
          <h4 className="font-heading font-bold text-[var(--color-text)]">No Agents Found</h4>
          <span className="text-xs text-[var(--color-muted)] mt-1">Adjust filters or search parameters.</span>
        </div>
      ) : viewMode === 'GROUP' ? (
        <div className="space-y-6">
          {['exec-ops', 'sec-risk', 'engineering', 'marketing', 'sales'].map(deptId => {
            const deptAgents = filteredDepartments.filter(d => d.departmentId === deptId);
            const deptHead = deptAgents.find(d => d.tier === 'head');
            const workers = deptAgents.filter(d => d.tier === 'worker');
            if (deptAgents.length === 0) return null;

            const deptNames: Record<string, string> = {
              'exec-ops': 'Executive & Financial Operations',
              'sec-risk': 'Security, Risk & Compliance',
              'engineering': 'Core Engineering & Product Delivery',
              'marketing': 'Marketing, Growth & Analytics',
              'sales': 'Sales, Intelligence & Support',
            };

            return (
              <div key={deptId} className="solid-card rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-[var(--color-bg)] border-b border-[var(--color-border)] flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[var(--color-text)] tracking-wider uppercase">{deptNames[deptId] || deptId}</h3>
                  <span className="text-[9px] font-mono text-[var(--color-muted)]">{workers.length} agents</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 p-4">
                  {deptHead && (
                    <div
                      onClick={() => onOpenDetailModal(deptHead)}
                      className="border border-[var(--color-accent)]/30 rounded-lg p-3 bg-[var(--color-accent-bg)]/10 cursor-pointer hover:bg-[var(--color-accent-bg)]/20 transition-all"
                    >
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="text-lg">{deptHead.icon}</span>
                        <span className="text-xs font-bold text-[var(--color-accent)]">{deptHead.name}</span>
                        <span className="text-[8px] font-mono font-bold uppercase tracking-widest text-[var(--color-accent)]/60 border border-[var(--color-accent)]/20 px-1 rounded">Head</span>
                      </div>
                      <p className="text-[10px] text-[var(--color-text-secondary)] line-clamp-2 leading-relaxed">{deptHead.role}</p>
                    </div>
                  )}
                  {workers.map(worker => (
                    <div
                      key={worker.id}
                      onClick={() => onOpenDetailModal(worker)}
                      className="border border-[var(--color-border)] rounded-lg p-3 cursor-pointer hover:bg-[var(--color-accent-bg)]/10 hover:border-[var(--color-accent)]/30 transition-all"
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-base">{worker.icon}</span>
                        <span className="text-xs font-semibold text-[var(--color-text)]">{worker.name}</span>
                        <span className={`ml-auto size-1.5 rounded-full ${
                          worker.status === 'active' ? 'bg-[var(--color-success)]' :
                          worker.status === 'degraded' ? 'bg-[var(--color-warning)]' :
                          'bg-[var(--color-muted)]'
                        }`} />
                      </div>
                      <p className="text-[10px] text-[var(--color-text-secondary)] line-clamp-1">{worker.role}</p>
                      <div className="flex items-center gap-2 mt-1.5 text-[9px] font-mono text-[var(--color-muted)]">
                        <span>{worker.model}</span>
                        <span>· L{worker.autonomyLevel}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          {/* Workers without dept */}
          {(() => {
            const unassigned = filteredDepartments.filter(d => !d.departmentId && d.tier !== 'orchestrator');
            if (unassigned.length === 0) return null;
            return (
              <div className="solid-card rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-[var(--color-bg)] border-b border-[var(--color-border)]">
                  <h3 className="text-xs font-bold text-[var(--color-text)] tracking-wider uppercase">Unassigned</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 p-4">
                  {unassigned.map(agent => (
                    <div
                      key={agent.id}
                      onClick={() => onOpenDetailModal(agent)}
                      className="border border-[var(--color-border)] rounded-lg p-3 cursor-pointer hover:bg-[var(--color-accent-bg)]/10 transition-all"
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-base">{agent.icon}</span>
                        <span className="text-xs font-semibold text-[var(--color-text)]">{agent.name}</span>
                      </div>
                      <p className="text-[10px] text-[var(--color-text-secondary)]">{agent.role}</p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      ) : viewMode === 'GRID' ? (

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredDepartments.map((dept) => {
            const budgetUsed = Math.round((dept.costToday / dept.dailyBudget) * 100);
            const isPulsing = dept.status === 'active';

            return (
              <div 
                key={dept.id} 
                onClick={() => onOpenDetailModal(dept)}
                className={`solid-card rounded flex flex-col justify-between p-5 relative overflow-hidden transition-all group cursor-pointer ${
                  isPulsing ? 'border-[var(--color-accent)]/30' : ''
                }`}
              >
                <div className="absolute top-0 right-0 h-10 w-10 bg-[var(--color-bg)] border-l border-b border-[var(--color-border)] flex items-center justify-center text-lg rounded-bl opacity-40 group-hover:opacity-100 transition-opacity">
                  {dept.icon}
                </div>

                <div>
                  <div className="flex items-center justify-between pr-8 border-b border-[var(--color-border-light)] pb-3 mb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-heading font-bold text-[var(--color-text)] group-hover:text-[var(--color-accent)] transition-colors uppercase tracking-wider">
                        {dept.name}
                      </span>
                    </div>
                    {getStatusBadge(dept)}
                  </div>

                  <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed mb-3">
                    {dept.role}
                  </p>

                  <div className="flex items-center justify-between text-[10px] font-mono border-t border-[var(--color-border-light)] pt-2.5 mt-2.5 text-[var(--color-muted)]">
                    <span>Model:</span>
                    <span className="text-[var(--color-text-secondary)] font-bold">{dept.model}</span>
                  </div>

                  <div className="flex items-center justify-between text-[10px] font-mono text-[var(--color-muted)] mt-1">
                    <span>Autonomy:</span>
                    <span className="text-[var(--color-text-secondary)] font-bold">Level {dept.autonomyLevel}</span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 bg-[var(--color-bg)] border border-[var(--color-border)] p-2.5 rounded text-center my-3 text-[10px] font-mono leading-none">
                    {dept.metrics.map((met, mi) => (
                      <div key={mi} className="border-r border-[var(--color-border)] last:border-0">
                        <span className="text-[var(--color-muted)] text-[9px] uppercase tracking-wider block">{met.label}</span>
                        <span className="text-[var(--color-accent)] font-bold block mt-1">{met.value}</span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5 mt-3">
                    <div className="flex items-center justify-between text-[11px] font-heading font-medium text-[var(--color-text-secondary)]">
                      <span className="truncate pr-2 uppercase text-[10px] tracking-wider text-[var(--color-muted)] font-mono">
                        Task: {dept.currentTask}
                      </span>
                      <span className="font-mono font-bold text-[var(--color-accent)] shrink-0">
                        {dept.progress === -1 ? 'Live' : `${dept.progress}%`}
                      </span>
                    </div>

                    <div className="h-1.5 w-full bg-[var(--color-bg)] rounded-full overflow-hidden relative">
                      {dept.progress === -1 ? (
                        <div className="h-full rounded-full bg-gradient-to-r from-[var(--color-accent)]/20 via-[var(--color-accent)] to-[var(--color-accent)]/20 w-4/5 animate-pulse" />
                      ) : (
                        <div 
                          className="h-full rounded-full bg-[var(--color-accent)] transition-all duration-500" 
                          style={{ width: `${dept.progress}%` }}
                        />
                      )}
                    </div>
                  </div>

                  <div className="bg-[var(--color-bg)] p-2 border-l border-[var(--color-accent)]/30 rounded mt-3.5 space-y-0.5 text-[10px] font-mono leading-tight flex flex-col">
                    <span className="text-[var(--color-muted)] font-bold uppercase tracking-widest text-[9px]">Latest:</span>
                    <span className="text-[var(--color-text-secondary)] line-clamp-1">{dept.lastAction}</span>
                    <span className="text-[var(--color-muted)] text-[8px] text-right mt-0.5 block italic">{dept.lastActionTime}</span>
                  </div>

                </div>

                <div className="mt-4 pt-3.5 border-t border-[var(--color-border-light)] space-y-2 select-none" onClick={(e) => e.stopPropagation()}>

                  <div className="flex items-center justify-between text-xs font-mono text-[var(--color-muted)]">
                    <span>Spend Today:</span>
                    <span className="text-[var(--color-text-secondary)] font-bold font-mono">
                      ${dept.costToday.toFixed(2)} / ${dept.dailyBudget.toFixed(2)}
                    </span>
                  </div>

                  <div className="h-1 w-full bg-[var(--color-border)] rounded-full overflow-hidden">
                    <div 
                      className={`h-full rounded-full ${
                        budgetUsed > 90 ? 'bg-[var(--color-danger)]' : budgetUsed > 65 ? 'bg-[var(--color-warning)]' : 'bg-[var(--color-secondary)]'
                      }`}
                      style={{ width: `${Math.min(budgetUsed, 100)}%` }}
                    />
                  </div>

                  <div className="flex gap-2 pt-2 text-[10px] font-mono">
                    <button
                      onClick={() => onPauseToggle(dept.id)}
                      className={`flex-1 flex items-center justify-center gap-1 py-1 rounded border transition-colors ${
                        dept.status === 'paused' 
                          ? 'border-[var(--color-accent)]/50 text-[var(--color-accent)] bg-[var(--color-accent-bg)]' 
                          : 'border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text-secondary)]'
                      }`}
                    >
                      {dept.status === 'paused' ? (
                        <><Play className="size-3" /> Resume</>
                      ) : (
                        <><Pause className="size-3" /> Pause</>
                      )}
                    </button>

                    <button
                      onClick={() => onKillToggle(dept.id)}
                      className={`flex-1 flex items-center justify-center gap-1 py-1 rounded border transition-colors ${
                        dept.status === 'killed' 
                          ? 'border-transparent bg-[var(--color-danger-bg)] text-[var(--color-danger)]' 
                          : 'border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-danger)]'
                      }`}
                    >
                      <Trash2 className="size-3 shrink-0" />
                      <span>{dept.status === 'killed' ? 'Restore' : 'Stop'}</span>
                    </button>
                  </div>

                </div>
              </div>
            );
          })}
        </div>
      ) : (

        <div className="solid-card rounded overflow-x-auto">
          <table className="w-full text-left font-heading text-sm text-[var(--color-text)] select-none border-collapse">
            <thead>
              <tr className="border-b border-[var(--color-border)] text-[var(--color-muted)] font-mono text-xs uppercase bg-[var(--color-bg)]">
                <th className="p-4">Agent</th>
                <th className="p-4">Current Task</th>
                <th className="p-4">Model</th>
                <th className="p-4 text-center">Autonomy</th>
                <th className="p-4 text-center">Metric</th>
                <th className="p-4 text-right">Daily Cost</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)] pr-1">
              {filteredDepartments.map((dept) => {
                const budgetUsed = Math.round((dept.costToday / dept.dailyBudget) * 100);
                const primaryMetric = dept.metrics[0];

                return (
                  <tr 
                    key={dept.id}
                    onClick={() => onOpenDetailModal(dept)}
                    className="hover:bg-[var(--color-accent-bg)] transition-colors cursor-pointer group"
                  >
                    <td className="p-4 flex items-center gap-3">
                      <span className="text-xl shrink-0">{dept.icon}</span>
                      <div>
                        <div className="font-bold uppercase tracking-wider group-hover:text-[var(--color-accent)] transition-colors text-[var(--color-text)]">{dept.name}</div>
                        <div className="text-[10px] text-[var(--color-muted)] font-mono mt-0.5 line-clamp-1 max-w-[190px]">
                          {dept.role}
                        </div>
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[var(--color-text-secondary)] truncate max-w-[180px]">{dept.currentTask}</span>
                        <span className="font-mono text-xs text-[var(--color-accent)]">({dept.progress === -1 ? 'Live' : `${dept.progress}%`})</span>
                      </div>
                    </td>
                    <td className="p-4 font-mono text-xs text-[var(--color-text-secondary)]">
                      {dept.model}
                    </td>
                    <td className="p-4 text-center text-xs font-mono font-bold text-[var(--color-text)]">
                      L{dept.autonomyLevel}
                    </td>
                    <td className="p-4 text-center">
                      {primaryMetric ? (
                        <div className="inline-block bg-[var(--color-bg)] border border-[var(--color-border)] rounded px-2 py-0.5 text-xs font-mono text-[var(--color-accent)]">
                          {primaryMetric.value} <span className="text-[8px] text-[var(--color-muted)] font-mono uppercase">{primaryMetric.label}</span>
                        </div>
                      ) : '-'}
                    </td>
                    <td className="p-4 text-right">
                      <div className="font-mono text-xs text-[var(--color-text-secondary)]">${dept.costToday.toFixed(2)}</div>
                      <div className="text-[10px] text-[var(--color-muted)] font-mono mt-0.5">Limit: ${dept.dailyBudget.toFixed(0)}</div>
                    </td>
                    <td className="p-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1.5 font-mono text-xs">
                        <button
                          onClick={() => onPauseToggle(dept.id)}
                          className="px-2 py-1 border border-[var(--color-border)] rounded hover:border-[var(--color-accent)]/55 hover:text-[var(--color-accent)] text-[var(--color-muted)]"
                        >
                          {dept.status === 'paused' ? 'Resume' : 'Pause'}
                        </button>
                        <button
                          onClick={() => onKillToggle(dept.id)}
                          className="px-2 py-1 border border-[var(--color-border)] rounded text-[var(--color-muted)] hover:text-[var(--color-danger)] hover:border-[var(--color-danger)]/50"
                        >
                          {dept.status === 'killed' ? 'Restore' : 'Stop'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
