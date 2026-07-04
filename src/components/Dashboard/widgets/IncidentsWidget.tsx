import * as React from 'react';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';

const severityColor = (s: string) => {
  switch (s) {
    case 'critical': return 'text-rose-500';
    case 'high': return 'text-amber-500';
    case 'medium': return 'text-cyan-500';
    default: return 'text-[var(--color-muted)]';
  }
};

export function IncidentsWidget({ data }: { data: DashboardSummary }) {
  const inc = data.incidents;
  const totalOpen = inc.open.length + inc.resolving.length;
  const criticalCount = inc.critical;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
        <AlertCircle className="size-3.5 text-rose-500" />
        Incidents
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className={`text-lg font-semibold ${criticalCount > 0 ? 'text-rose-500' : totalOpen > 0 ? 'text-amber-500' : 'text-emerald-500'}`}>
          {totalOpen > 0 ? `${totalOpen} active` : 'None active'}
        </span>
      </div>
      {criticalCount > 0 && (
        <div className="flex items-center gap-1 text-[10px] text-rose-500 font-medium">
          <AlertCircle className="size-3" /> {criticalCount} critical
        </div>
      )}
      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)] flex items-center gap-0.5"><Loader2 className="size-2.5" /> Open</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{inc.open.length}</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)] flex items-center gap-0.5"><CheckCircle2 className="size-2.5" /> Resolved</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{inc.resolved.length}</p>
        </div>
      </div>

      {inc.open.length > 0 && (
        <div className="space-y-1">
          {inc.open.slice(0, 3).map(i => (
            <div key={i.id} className="flex items-center justify-between text-[10px] p-1.5 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
              <span className="truncate max-w-[120px] text-[var(--color-text)]">{i.title}</span>
              <span className={`font-medium ${severityColor(i.severity)}`}>{i.severity}</span>
            </div>
          ))}
        </div>
      )}

      {totalOpen === 0 && (
        <p className="text-xs text-[var(--color-muted)] text-center py-1">All systems operational</p>
      )}
    </div>
  );
}
