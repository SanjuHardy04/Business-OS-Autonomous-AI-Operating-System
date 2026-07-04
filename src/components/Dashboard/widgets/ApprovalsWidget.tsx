import * as React from 'react';
import { ClipboardCheck, Clock, AlertTriangle } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';

const riskColor = (risk: string) => {
  const r = risk.toLowerCase();
  if (r === 'critical' || r === 'high') return 'text-rose-500';
  if (r === 'medium') return 'text-amber-500';
  return 'text-cyan-500';
};

export function ApprovalsWidget({ data }: { data: DashboardSummary }) {
  const a = data.approvals;
  const hasPending = a.pendingCount > 0;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
          <ClipboardCheck className="size-3.5 text-amber-500" />
          Approvals
        </div>
        {hasPending ? (
          <span className="text-[10px] flex items-center gap-1 text-amber-500 font-medium">
            <Clock className="size-3" /> {a.pendingCount} pending
          </span>
        ) : (
          <span className="text-[10px] text-emerald-500">✅ All caught up</span>
        )}
      </div>

      <div className="flex items-baseline gap-1.5">
        <span className={`text-2xl font-semibold ${hasPending ? 'text-amber-500' : 'text-emerald-500'}`}>
          {hasPending ? `${a.pendingCount} pending` : 'Up to date'}
        </span>
      </div>

      {a.highRiskCount > 0 && (
        <div className="flex items-center gap-1 text-[10px] text-rose-500 font-medium">
          <AlertTriangle className="size-3" /> {a.highRiskCount} high risk
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 text-[10px]">
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-2">
          <span className="text-[var(--color-muted)]">Total Impact</span>
          <p className="font-mono font-medium text-[var(--color-text)]">${a.totalImpact.toLocaleString()}</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-2">
          <span className="text-[var(--color-muted)]">Oldest</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{a.oldestHours.toFixed(0)}h</p>
        </div>
      </div>

      {a.pending.length > 0 ? (
        <div className="space-y-1">
          {a.pending.slice(0, 4).map(p => (
            <div key={p.id} className="flex items-center justify-between text-[10px] p-1.5 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
              <div className="truncate max-w-[140px]">
                <span className="text-[var(--color-text)]">{p.action}</span>
                <span className={`ml-1 ${riskColor(p.risk)}`}>{p.risk}</span>
              </div>
              <span className="text-[var(--color-muted)]">{p.ageHours.toFixed(0)}h</span>
            </div>
          ))}
          {a.pending.length > 4 && (
            <p className="text-[10px] text-[var(--color-muted)] text-center">+{a.pending.length - 4} more</p>
          )}
        </div>
      ) : (
        <p className="text-xs text-[var(--color-muted)] text-center py-2">No pending approvals</p>
      )}
    </div>
  );
}
