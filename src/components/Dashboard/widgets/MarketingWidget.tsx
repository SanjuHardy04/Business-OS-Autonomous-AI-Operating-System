import * as React from 'react';
import { Megaphone, DollarSign } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';

function formatCurrency(n: number): string {
  return n >= 1000 ? `$${(n / 1000).toFixed(1)}K` : `$${n.toFixed(0)}`;
}

export function MarketingWidget({ data }: { data: DashboardSummary }) {
  const m = data.marketing;
  const channelCount = Object.keys(m.byChannel).length;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
        <Megaphone className="size-3.5 text-pink-500" />
        Marketing ROI
      </div>
      <div className="grid grid-cols-3 gap-1.5 text-[10px]">
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">Spend</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{formatCurrency(m.spend)}</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">ROAS</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{m.roas.toFixed(1)}x</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">CAC</span>
          <p className="font-mono font-medium text-[var(--color-text)]">${m.cac.toFixed(0)}</p>
        </div>
      </div>

      {channelCount > 0 && (
        <div className="flex flex-wrap gap-1 text-[10px]">
          {Object.entries(m.byChannel).slice(0, 4).map(([channel, val]) => (
            <span key={channel} className="px-1.5 py-0.5 rounded-full bg-[var(--color-surface-secondary)] dark:bg-[#141210] text-[var(--color-text)]">
              {channel}: {formatCurrency(val)}
            </span>
          ))}
          {channelCount > 4 && (
            <span className="text-[var(--color-muted)]">+{channelCount - 4}</span>
          )}
        </div>
      )}

      {channelCount === 0 && (
        <p className="text-xs text-[var(--color-muted)] text-center py-1">No channel data</p>
      )}
    </div>
  );
}
