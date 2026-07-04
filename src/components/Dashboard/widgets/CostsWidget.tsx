import * as React from 'react';
import { Receipt, TrendingUp } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';

function formatCurrency(n: number): string {
  return n >= 1000 ? `$${(n / 1000).toFixed(1)}K` : `$${n.toFixed(0)}`;
}

export function CostsWidget({ data }: { data: DashboardSummary }) {
  const c = data.costs;
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
        <Receipt className="size-3.5 text-orange-500" />
        Costs
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-lg font-semibold text-[var(--color-text)]">{formatCurrency(c.total)}</span>
        <span className="text-[10px] text-[var(--color-muted)]">/mo</span>
      </div>
      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
        {Object.entries(c.breakdown).map(([key, val]) => (
          <div key={key} className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
            <span className="text-[var(--color-muted)] capitalize">{key}</span>
            <p className="font-mono font-medium text-[var(--color-text)]">{formatCurrency(val)}</p>
          </div>
        ))}
      </div>
      {Object.keys(c.breakdown).length === 0 && (
        <p className="text-xs text-[var(--color-muted)] text-center py-2">No cost data</p>
      )}
    </div>
  );
}
