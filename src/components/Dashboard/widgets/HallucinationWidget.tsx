import * as React from 'react';
import { Brain, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';

export function HallucinationWidget({ data }: { data: DashboardSummary }) {
  const h = data.hallucination;
  const confidencePct = (h.avgConfidence * 100).toFixed(0);
  const isHealthy = h.avgConfidence >= 0.70;
  const isWarning = h.blockRate > 5;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1.5">
          <Brain className="size-4 text-cyan-500" />
          <span className="text-xs font-semibold text-[var(--color-text)]">Hallucination Guard</span>
        </div>
        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
          isHealthy ? 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-600' : 'bg-amber-100 dark:bg-amber-950/30 text-amber-600'
        }`}>
          {h.enabled ? (isHealthy ? 'Healthy' : 'Attention') : 'Disabled'}
        </span>
      </div>

      <div className="flex items-end gap-2 mb-3">
        <span className={`text-2xl font-bold ${isHealthy ? 'text-emerald-500' : 'text-amber-500'}`}>
          {confidencePct}%
        </span>
        <span className="text-[10px] text-[var(--color-muted)] mb-1">confidence</span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="flex flex-col items-center p-2 rounded-lg bg-[var(--color-bg)]">
          <CheckCircle className="size-3.5 text-emerald-500 mb-0.5" />
          <span className="text-xs font-bold text-[var(--color-text)]">{h.totalChecks}</span>
          <span className="text-[9px] text-[var(--color-muted)]">checks</span>
        </div>
        <div className="flex flex-col items-center p-2 rounded-lg bg-[var(--color-bg)]">
          <XCircle className={`size-3.5 mb-0.5 ${isWarning ? 'text-red-500' : 'text-emerald-500'}`} />
          <span className="text-xs font-bold text-[var(--color-text)]">{h.totalBlocked}</span>
          <span className="text-[9px] text-[var(--color-muted)]">blocked</span>
        </div>
        <div className="flex flex-col items-center p-2 rounded-lg bg-[var(--color-bg)]">
          <AlertTriangle className={`size-3.5 mb-0.5 ${isWarning ? 'text-amber-500' : 'text-emerald-500'}`} />
          <span className="text-xs font-bold text-[var(--color-text)]">{h.blockRate}%</span>
          <span className="text-[9px] text-[var(--color-muted)]">block rate</span>
        </div>
      </div>

      {h.lastChecked && (
        <div className="mt-2 text-[9px] text-[var(--color-muted)] text-right">
          Last: {new Date(h.lastChecked).toLocaleTimeString()}
        </div>
      )}
    </div>
  );
}
