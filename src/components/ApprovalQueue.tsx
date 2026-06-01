'use client';

import * as React from 'react';
import { 
  CheckSquare, Check, X, ShieldAlert, Cpu, AlertTriangle, 
  Search, SlidersHorizontal, Info, RefreshCw, BarChart3, CornerDownRight, Zap
} from 'lucide-react';
import { Approval, Department } from '../types';

interface ApprovalQueueProps {
  approvals: Approval[];
  departments: Department[];
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onOpenDeptDetail: (deptId: string) => void;
}

export function ApprovalQueue({
  approvals,
  departments,
  onApprove,
  onReject,
  onOpenDeptDetail
}: ApprovalQueueProps) {
  const [searchTerm, setSearchTerm] = React.useState('');
  const [riskFilter, setRiskFilter] = React.useState<'ALL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (approvals.length > 0 && (!selectedId || !approvals.some(a => a.id === selectedId))) {
      setSelectedId(approvals[0].id);
    } else if (approvals.length === 0) {
      setSelectedId(null);
    }
  }, [approvals, selectedId]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (approvals.length === 0 || !selectedId) return;
      const currentIndex = approvals.findIndex(a => a.id === selectedId);
      
      if (e.key === 'j' || e.key === 'ArrowDown') {
        const nextIndex = (currentIndex + 1) % approvals.length;
        setSelectedId(approvals[nextIndex].id);
        e.preventDefault();
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        const prevIndex = (currentIndex - 1 + approvals.length) % approvals.length;
        setSelectedId(approvals[prevIndex].id);
        e.preventDefault();
      } else if (e.key === 'a' && e.ctrlKey) {
        onApprove(selectedId);
        e.preventDefault();
      } else if (e.key === 'r' && e.ctrlKey) {
        onReject(selectedId);
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [approvals, selectedId, onApprove, onReject]);

  const filteredApprovals = React.useMemo(() => {
    return approvals.filter(appr => {
      const matchesSearch = 
        appr.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
        appr.summary.toLowerCase().includes(searchTerm.toLowerCase()) ||
        appr.department.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesRisk = riskFilter === 'ALL' || appr.risk === riskFilter;
      
      return matchesSearch && matchesRisk;
    });
  }, [approvals, searchTerm, riskFilter]);

  const selectedApproval = approvals.find(a => a.id === selectedId) || filteredApprovals[0] || null;

  const totalCount = approvals.length;
  const highRiskCount = approvals.filter(a => a.risk === 'HIGH').length;
  const mediumRiskCount = approvals.filter(a => a.risk === 'MEDIUM').length;
  const avgConfidence = totalCount > 0 
    ? Math.round(approvals.reduce((sum, a) => sum + a.confidence, 0) / totalCount)
    : 100;

  return (
    <div className="space-y-6 fade-in pb-16 select-none max-w-full">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="solid-card p-4 rounded-xl flex items-center space-x-3.5">
          <div className="p-2.5 rounded-lg bg-[var(--color-accent-bg)] text-[var(--color-accent)]">
            <CheckSquare className="size-5" />
          </div>
          <div>
            <div className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider">Total Queue</div>
            <div className="text-xl font-bold font-mono text-[var(--color-text)]">{totalCount} Pending</div>
          </div>
        </div>

        <div className="solid-card p-4 rounded-xl flex items-center space-x-3.5">
          <div className="p-2.5 rounded-lg bg-[var(--color-danger-bg)] text-[var(--color-danger)] relative">
            <ShieldAlert className="size-5" />
            {highRiskCount > 0 && (
              <span className="absolute top-1 right-1 size-2 rounded-full bg-[var(--color-danger)]" />
            )}
          </div>
          <div>
            <div className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider">High Risk</div>
            <div className="text-xl font-bold font-mono text-[var(--color-danger)]">{highRiskCount} Critical</div>
          </div>
        </div>

        <div className="solid-card p-4 rounded-xl flex items-center space-x-3.5">
          <div className="p-2.5 rounded-lg bg-[var(--color-warning-bg)] text-[var(--color-warning)]">
            <AlertTriangle className="size-5" />
          </div>
          <div>
            <div className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider">Medium Risk</div>
            <div className="text-xl font-bold font-mono text-[var(--color-warning)]">{mediumRiskCount} Items</div>
          </div>
        </div>

        <div className="solid-card p-4 rounded-xl flex items-center space-x-3.5">
          <div className="p-2.5 rounded-lg bg-[var(--color-accent-bg)] text-[var(--color-accent)]">
            <Cpu className="size-5" />
          </div>
          <div>
            <div className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider">Avg Confidence</div>
            <div className="text-xl font-bold font-mono text-[var(--color-accent)]">{avgConfidence}%</div>
          </div>
        </div>
      </div>

      <div className="solid-card p-4 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-1.5 bg-[var(--color-bg)] p-1 rounded-lg border border-[var(--color-border)] self-start">
          {(['ALL', 'HIGH', 'MEDIUM', 'LOW'] as const).map(tab => {
            const count = tab === 'ALL' ? totalCount : approvals.filter(a => a.risk === tab).length;
            const isActive = riskFilter === tab;
            
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setRiskFilter(tab)}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md tracking-wider flex items-center gap-1.5 transition-all ${
                  isActive 
                    ? 'bg-[var(--color-accent)] text-white dark:text-[#141210] font-bold' 
                    : 'text-[var(--color-muted)] hover:text-[var(--color-text-secondary)]'
                }`}
              >
                {tab}
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                  isActive ? 'bg-white/25 text-white dark:text-[#141210]' : 'bg-[var(--color-bg)] text-[var(--color-muted)]'
                }`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-2.5 size-4 text-[var(--color-muted)]" />
          <input
            type="text"
            placeholder="Search decisions, agents, or summaries..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-solid)] font-mono text-[var(--color-text)] placeholder:text-[var(--color-muted)] focus:outline-none focus:border-[var(--color-accent)]/50"
          />
        </div>
      </div>

      {totalCount === 0 ? (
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
              The approval queue is empty. All agents are operating within their allowed autonomy levels.
            </p>
          </div>
          <div className="pt-2">
            <div className="text-[10px] font-mono text-[var(--color-accent)]/60 px-3 py-1 rounded bg-[var(--color-accent-bg)] border border-[var(--color-accent)]/15 leading-none">
              All systems nominal
            </div>
          </div>
        </div>
      ) : filteredApprovals.length === 0 ? (
        <div className="solid-card p-12 rounded-xl flex flex-col items-center justify-center text-center">
          <Info className="size-8 text-[var(--color-warning)] mb-2" />
          <p className="text-xs font-mono text-[var(--color-text-secondary)]">No decisions match your current filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
          <div className="lg:col-span-3 space-y-3 max-h-[660px] overflow-y-auto pr-2 scrollbar-thin">
            <div className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-widest pl-1 mb-1 flex items-center gap-2">
              <span>Queue</span>
              <span className="h-px bg-[var(--color-border)] flex-1" />
              <span className="text-[9px]">Select for details</span>
            </div>

            {filteredApprovals.map((appr) => {
              const isSelected = selectedId === appr.id;
              const riskColor = 
                appr.risk === 'HIGH' ? 'text-[var(--color-danger)] border-[var(--color-danger)] bg-[var(--color-danger-bg)]' : 
                appr.risk === 'MEDIUM' ? 'text-[var(--color-warning)] border-[var(--color-warning)] bg-[var(--color-warning-bg)]' : 
                'text-[var(--color-accent)] border-[var(--color-accent)] bg-[var(--color-accent-bg)]';

              return (
                <div
                  key={appr.id}
                  onClick={() => setSelectedId(appr.id)}
                  className={`solid-card p-4 rounded-xl border transition-all cursor-pointer text-left relative ${
                    isSelected 
                      ? 'border-[var(--color-accent)]/60 scale-[1.01]' 
                      : 'border-[var(--color-border)] hover:border-[var(--color-accent)]/30'
                  }`}
                >
                  {isSelected && (
                    <div className="absolute left-0 top-3 bottom-3 w-1 bg-[var(--color-accent)] rounded-r" />
                  )}

                  <div className="flex items-center justify-between mb-2">
                    <span className="bg-[var(--color-accent-bg)] text-[var(--color-accent)] text-[9px] font-mono font-bold px-2 py-0.5 rounded tracking-widest uppercase">
                      {appr.department}
                    </span>
                    <span className={`text-[9px] font-mono px-2 py-0.5 rounded border tracking-widest font-bold ${riskColor}`}>
                      {appr.risk} RISK
                    </span>
                  </div>

                  <h3 className="font-heading font-black text-sm text-[var(--color-text)] uppercase tracking-wide leading-tight">
                    {appr.action}
                  </h3>
                  <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed mt-1 mb-3.5 line-clamp-2">
                    {appr.summary}
                  </p>

                  <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-2.5 text-[10px] font-mono text-[var(--color-text-secondary)]">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[var(--color-muted)]">Est. Cost:</span>
                      <span className="text-[var(--color-text)] font-bold">{appr.costImpact}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[var(--color-muted)]">Confidence:</span>
                      <span className="text-[var(--color-accent)] font-bold">{appr.confidence}%</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-2 space-y-4">
            <div className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-widest pl-1 mb-1 flex items-center gap-2">
              <span>Details</span>
              <span className="h-px bg-[var(--color-border)] flex-1" />
            </div>

            {selectedApproval && (
              <div className="solid-card rounded-xl border border-[var(--color-accent)]/25 overflow-hidden flex flex-col justify-between h-auto">
                <div className="p-5 border-b border-[var(--color-border)] bg-[var(--color-bg)]">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center space-x-2">
                      <span className="size-2 rounded-full bg-[var(--color-accent)]" />
                      <span className="text-[10px] font-mono font-bold text-[var(--color-accent)] tracking-widest uppercase">
                        {selectedApproval.department}
                      </span>
                    </div>
                    <span className="text-[9px] font-mono text-[var(--color-muted)] uppercase">ID: #{selectedApproval.id.slice(0, 8)}</span>
                  </div>

                  <h3 className="text-base font-heading font-black text-[var(--color-text)] uppercase tracking-wide leading-snug">
                    {selectedApproval.action}
                  </h3>
                  <p className="text-xs text-[var(--color-text-secondary)] mt-2 leading-relaxed">
                    {selectedApproval.summary}
                  </p>
                </div>

                <div className="p-5 space-y-4 text-xs overflow-y-auto max-h-[385px] scrollbar-thin">
                  <div className="grid grid-cols-2 gap-3 pb-2">
                    <div className="bg-[var(--color-bg)] border border-[var(--color-border)] p-2.5 rounded-lg font-mono">
                      <span className="block text-[9px] text-[var(--color-muted)] uppercase">Cost Impact</span>
                      <span className="text-sm font-bold text-[var(--color-text)] mt-1 block">{selectedApproval.costImpact}</span>
                    </div>
                    <div className="bg-[var(--color-bg)] border border-[var(--color-border)] p-2.5 rounded-lg font-mono">
                      <span className="block text-[9px] text-[var(--color-muted)] uppercase">Confidence</span>
                      <span className="text-sm font-bold text-[var(--color-accent)] mt-1 block">{selectedApproval.confidence}%</span>
                    </div>
                  </div>

                  <div className="space-y-1 bg-[var(--color-bg)] p-3 rounded-lg border border-[var(--color-border)]">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-text)] font-mono">
                      <Info className="size-3.5 text-[var(--color-accent)]" />
                      <span>AI Reasoning</span>
                    </div>
                    <p className="text-[var(--color-text-secondary)] leading-relaxed pl-5 text-[11px]">
                      {selectedApproval.details}
                    </p>
                  </div>

                  <div className="space-y-1 bg-[var(--color-danger-bg)] p-3 rounded-lg border border-[var(--color-danger)]/20">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-danger)] font-mono">
                      <ShieldAlert className="size-3.5" />
                      <span>Risk Assessment</span>
                    </div>
                    <p className="text-[var(--color-text-secondary)] leading-relaxed pl-5 text-[11px]">
                      {selectedApproval.risks}
                    </p>
                  </div>

                  <div className="space-y-1 bg-[var(--color-bg)] p-3 rounded-lg border border-[var(--color-border)]">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-text)] font-mono">
                      <CornerDownRight className="size-3.5 text-[var(--color-muted)]" />
                      <span>Alternatives</span>
                    </div>
                    <p className="text-[var(--color-text-secondary)] leading-relaxed pl-5 text-[11px]">
                      {selectedApproval.alternatives}
                    </p>
                  </div>

                  <div className="space-y-1 bg-[var(--color-warning-bg)] p-3 rounded-lg border border-[var(--color-warning)]/20">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--color-warning)] font-mono">
                      <Zap className="size-3.5" />
                      <span>Rollback Plan</span>
                    </div>
                    <p className="text-[var(--color-text-secondary)] leading-relaxed pl-5 text-[11px] font-mono text-[10px]">
                      {selectedApproval.rollbackPlan}
                    </p>
                  </div>
                </div>

                <div className="p-4 bg-[var(--color-bg)] border-t border-[var(--color-border)] flex gap-3">
                  <button
                    type="button"
                    onClick={() => onReject(selectedApproval.id)}
                    className="flex-1 py-3 text-xs bg-transparent hover:bg-[var(--color-danger-bg)] text-[var(--color-danger)] hover:text-[var(--color-danger)] border border-[var(--color-danger)]/20 hover:border-[var(--color-danger)] rounded-xl transition-all font-mono font-bold tracking-wider uppercase flex items-center justify-center gap-1.5"
                  >
                    <X className="size-4" /> Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => onApprove(selectedApproval.id)}
                    className="flex-1 py-3 text-xs bg-[var(--color-accent)] hover:bg-[var(--color-accent)]/95 text-white dark:text-[#141210] rounded-xl transition-all font-mono font-black tracking-wider uppercase flex items-center justify-center gap-1.5 border border-transparent"
                  >
                    <Check className="size-4" /> Approve
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
