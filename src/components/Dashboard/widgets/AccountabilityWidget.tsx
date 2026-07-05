import * as React from 'react';
import { BarChart3, TrendingUp, TrendingDown, AlertTriangle, Ghost, Snowflake } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';
import { api } from '../../../api/client';

export function AccountabilityWidget({ data: _data }: { data: DashboardSummary }) {
  const [summary, setSummary] = React.useState<Record<string, unknown>>({});
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let mounted = true;
    api.accountability.summary()
      .then(s => { if (mounted) setSummary(s as Record<string, unknown>); })
      .catch(e => { if (mounted) setError(e.message); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  const avg = summary.averageScore as number | undefined;
  const total = summary.total as number | undefined;
  const elite = summary.eliteCount as number | undefined;
  const locked = summary.lockedCount as number | undefined;
  const warning = summary.warningCount as number | undefined;
  const byThreshold = (summary.byThreshold || {}) as Record<string, number>;
  const topAgents = (summary.topAgents || []) as Array<{ agentId: string; agentName: string; score: number }>;
  const activeWarnings = summary.activeWarnings as number | undefined;
  const frozenCount = summary.frozenCount as number | undefined;
  const zombieCount = summary.zombieCount as number | undefined;

  if (loading) {
    return (
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 animate-pulse">
        <div className="h-3 w-24 bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded mb-3" />
        <div className="h-8 w-16 bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded mb-2" />
        <div className="h-4 w-32 bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider mb-2">
          <BarChart3 className="size-3.5 text-indigo-500" />
          Accountability Score
        </div>
        <p className="text-[10px] text-[var(--color-muted)]">Unavailable</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
        <BarChart3 className="size-3.5 text-indigo-500" />
        Accountability Score
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-lg font-semibold text-[var(--color-text)]">{avg?.toFixed(1) || '—'}</span>
        <span className="text-[10px] text-[var(--color-muted)]">fleet avg · {total || 0} agents</span>
      </div>
      <div className="grid grid-cols-5 gap-1 text-[10px]">
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1 text-center">
          <span className="block font-mono font-medium text-emerald-600 dark:text-emerald-400">{elite || 0}</span>
          <span className="text-[8px] text-[var(--color-muted)]">Elite</span>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1 text-center">
          <span className="block font-mono font-medium">{((byThreshold.normal || 0)).toString()}</span>
          <span className="text-[8px] text-[var(--color-muted)]">Normal</span>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1 text-center">
          <span className="block font-mono font-medium text-amber-600 dark:text-amber-400">{warning || 0}</span>
          <span className="text-[8px] text-[var(--color-muted)]">Warning</span>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1 text-center">
          <span className="block font-mono font-medium text-orange-600 dark:text-orange-400">{(byThreshold.reduced || 0).toString()}</span>
          <span className="text-[8px] text-[var(--color-muted)]">Reduced</span>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1 text-center">
          <span className="block font-mono font-medium text-rose-600 dark:text-rose-400">{locked || 0}</span>
          <span className="text-[8px] text-[var(--color-muted)]">Locked</span>
        </div>
      </div>

      {(activeWarnings && activeWarnings > 0) || (frozenCount && frozenCount > 0) || (zombieCount && zombieCount > 0) ? (
        <div className="flex items-center gap-2 text-[10px]">
          {activeWarnings && activeWarnings > 0 && (
            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="size-3" />{activeWarnings}
            </span>
          )}
          {frozenCount && frozenCount > 0 && (
            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400">
              <Snowflake className="size-3" />{frozenCount}
            </span>
          )}
          {zombieCount && zombieCount > 0 && (
            <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400">
              <Ghost className="size-3" />{zombieCount}
            </span>
          )}
        </div>
      ) : null}

      {topAgents.length > 0 && (
        <div className="space-y-1">
          <p className="text-[9px] text-[var(--color-muted)] uppercase tracking-wider">Top</p>
          {topAgents.slice(0, 3).map(a => (
            <div key={a.agentId} className="flex items-center justify-between text-[10px] p-1.5 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
              <span className="text-[var(--color-text)] truncate max-w-[100px]">{a.agentName}</span>
              <span className="font-mono text-[var(--color-text)]">{a.score.toFixed(1)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
