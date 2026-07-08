import * as React from 'react';
import { Microscope, TrendingDown, Activity } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';

export function ModelLabWidget({ data }: { data: DashboardSummary }) {
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
        <Microscope className="size-3.5 text-emerald-500" />
        Model Lab
      </div>
      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">Accuracy</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{(data.modelQuality.accuracy * 100).toFixed(1)}%</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)] flex items-center gap-0.5">
            <Activity className="size-2.5 text-amber-500" /> Drift
          </span>
          <p className="font-mono font-medium text-amber-500">{(data.modelQuality.hallucinationRate * 100).toFixed(1)}%</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">Latency</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{data.modelQuality.latency.toFixed(0)}ms</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)] flex items-center gap-0.5">
            <TrendingDown className="size-2.5 text-rose-500" /> Cost/1K
          </span>
          <p className="font-mono font-medium text-[var(--color-text)]">${data.modelQuality.costPer1k.toFixed(3)}</p>
        </div>
      </div>
    </div>
  );
}
