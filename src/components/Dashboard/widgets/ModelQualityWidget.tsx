import * as React from 'react';
import { Brain, TrendingDown } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';

export function ModelQualityWidget({ data }: { data: DashboardSummary }) {
  const mq = data.modelQuality;
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
        <Brain className="size-3.5 text-violet-500" />
        Model Quality
      </div>
      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">Accuracy</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{(mq.accuracy * 100).toFixed(1)}%</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)] flex items-center gap-0.5">
            <TrendingDown className="size-2.5 text-rose-500" /> Hallucinations
          </span>
          <p className="font-mono font-medium text-rose-500">{(mq.hallucinationRate * 100).toFixed(2)}%</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">Latency</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{mq.latency.toFixed(0)}ms</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">Cost/1K</span>
          <p className="font-mono font-medium text-[var(--color-text)]">${mq.costPer1k.toFixed(3)}</p>
        </div>
      </div>
    </div>
  );
}
