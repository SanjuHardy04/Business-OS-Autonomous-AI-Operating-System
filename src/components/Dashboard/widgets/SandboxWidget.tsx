import * as React from 'react';
import { Beaker, FlaskConical, Loader2, Clock, AlertTriangle, DollarSign } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';
import { api } from '../../../api/client';

export function SandboxWidget({ data: _data }: { data: DashboardSummary }) {
  const [summary, setSummary] = React.useState<{
    totalExperiments: number;
    activeExperiments: number;
    pendingApproval: number;
    passRate: number;
    agentsTracked: number;
    agentsBlocked: number;
    totalSavingsFound: number;
  } | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let mounted = true;
    api.sandbox.summary()
      .then(s => { if (mounted) setSummary(s); })
      .catch(e => { if (mounted) setError(e.message); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  if (loading) {
    return (
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 animate-pulse">
        <div className="h-3 w-20 bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded mb-3" />
        <div className="h-8 w-16 bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded mb-2" />
        <div className="h-4 w-28 bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        <div className="flex items-center gap-2 text-xs text-red-500 mb-2">
          <AlertTriangle className="size-3.5" />
          Sandbox unavailable
        </div>
        <div className="text-[10px] text-[var(--color-muted)]">{error}</div>
      </div>
    );
  }

  if (!summary) return null;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-1.5">
          <Beaker className="size-4 text-purple-500" />
          <span className="text-xs font-semibold text-[var(--color-text)]">Sandbox Lab</span>
        </div>
        <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
          summary.totalExperiments > 0
            ? 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
            : 'bg-gray-100 dark:bg-gray-800 text-gray-500'
        }`}>
          {summary.totalExperiments > 0 ? `${summary.passRate}% pass` : 'No data'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-2">
          <div className="flex items-center gap-1 text-[10px] text-[var(--color-muted)] mb-0.5">
            <FlaskConical className="size-3" />
            Total
          </div>
          <div className="text-lg font-bold text-[var(--color-text)]">{summary.totalExperiments}</div>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-2">
          <div className="flex items-center gap-1 text-[10px] text-[var(--color-muted)] mb-0.5">
            <Loader2 className="size-3 text-purple-500" />
            Active
          </div>
          <div className="text-lg font-bold text-[var(--color-text)]">{summary.activeExperiments}</div>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-2">
          <div className="flex items-center gap-1 text-[10px] text-[var(--color-muted)] mb-0.5">
            <Clock className="size-3 text-orange-500" />
            Pending
          </div>
          <div className="text-lg font-bold text-[var(--color-text)]">{summary.pendingApproval}</div>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-2">
          <div className="flex items-center gap-1 text-[10px] text-[var(--color-muted)] mb-0.5">
            <DollarSign className="size-3 text-emerald-500" />
            Savings
          </div>
          <div className="text-lg font-bold text-[var(--color-text)]">${summary.totalSavingsFound}</div>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between text-[10px] text-[var(--color-muted)]">
        <span>{summary.agentsTracked} agents tracked</span>
        {summary.agentsBlocked > 0 && (
          <span className="text-red-500 flex items-center gap-1">
            <AlertTriangle className="size-3" />
            {summary.agentsBlocked} blocked
          </span>
        )}
      </div>
    </div>
  );
}
