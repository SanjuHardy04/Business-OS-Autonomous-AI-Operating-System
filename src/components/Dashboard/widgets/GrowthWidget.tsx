import * as React from 'react';
import { TrendingUp, Users } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';

export function GrowthWidget({ data }: { data: DashboardSummary }) {
  const g = data.growth;
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
        <TrendingUp className="size-3.5 text-emerald-500" />
        Growth
      </div>
      <div className="grid grid-cols-3 gap-1.5 text-[10px]">
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">Signups</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{g.signups.toLocaleString()}</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">Activation</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{(g.activation * 100).toFixed(0)}%</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">Retention</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{(g.retention * 100).toFixed(0)}%</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">LTV</span>
          <p className="font-mono font-medium text-[var(--color-text)]">${g.ltv.toFixed(0)}</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">CAC</span>
          <p className="font-mono font-medium text-[var(--color-text)]">${g.cac.toFixed(0)}</p>
        </div>
      </div>
    </div>
  );
}
