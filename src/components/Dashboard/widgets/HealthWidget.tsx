import * as React from 'react';
import { HeartPulse, Activity, Gauge } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';

export function HealthWidget({ data }: { data: DashboardSummary }) {
  const h = data.health;
  const uptimePct = h.uptime * 100;
  const isHealthy = uptimePct >= 99.9;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
        <HeartPulse className="size-3.5 text-emerald-500" />
        System Health
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className={`text-lg font-semibold ${isHealthy ? 'text-emerald-500' : 'text-amber-500'}`}>
          {uptimePct.toFixed(2)}%
        </span>
        <span className="text-[10px] text-[var(--color-muted)]">uptime</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5 text-[10px]">
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">Error Rate</span>
          <p className={`font-mono font-medium ${h.errorRate > 0.01 ? 'text-rose-500' : 'text-[var(--color-text)]'}`}>
            {(h.errorRate * 100).toFixed(2)}%
          </p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">P95</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{h.p95Latency.toFixed(0)}ms</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">Queue</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{h.queueDepth}</p>
        </div>
      </div>
    </div>
  );
}
