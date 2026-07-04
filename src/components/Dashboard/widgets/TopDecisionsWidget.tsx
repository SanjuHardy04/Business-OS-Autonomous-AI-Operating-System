import * as React from 'react';
import { Lightbulb, ChevronRight } from 'lucide-react';
import type { DashboardSummary, TopDecision } from '../../../../server/dashboard/types';

function daysFromDeadline(deadline: string): number | undefined {
  try {
    const d = new Date(deadline);
    if (isNaN(d.getTime())) return undefined;
    return Math.ceil((d.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  } catch {
    return undefined;
  }
}

function riskColor(risk: TopDecision['risk']) {
  if (risk === 'critical') return 'text-rose-500';
  if (risk === 'high') return 'text-amber-500';
  if (risk === 'medium') return 'text-cyan-500';
  return 'text-[var(--color-muted)]';
}

function riskBg(risk: TopDecision['risk']) {
  if (risk === 'critical') return 'bg-rose-100 dark:bg-rose-950/20 text-rose-600 dark:text-rose-400';
  if (risk === 'high') return 'bg-amber-100 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400';
  if (risk === 'medium') return 'bg-cyan-100 dark:bg-cyan-950/20 text-cyan-600 dark:text-cyan-400';
  return '';
}

function urgencyDot(deadline: string) {
  const days = daysFromDeadline(deadline);
  if (days === undefined) return 'bg-[var(--color-border)]';
  if (days <= 1) return 'bg-rose-500';
  if (days <= 7) return 'bg-amber-500';
  return 'bg-emerald-500';
}

export function TopDecisionsWidget({ data }: { data: DashboardSummary }) {
  const decisions = data.topDecisions;
  const hasDecisions = decisions.length > 0;

  if (!hasDecisions) {
    return (
      <div className="rounded-xl border-2 border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-6 space-y-2">
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
          <Lightbulb className="size-4 text-amber-500" />
          Top Decisions
        </div>
        <p className="text-xs text-[var(--color-muted)] text-center py-2">No decisions to show</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border-2 border-amber-200/50 dark:border-amber-500/20 bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
          <Lightbulb className="size-4 text-amber-500" />
          Top Decisions
        </div>
        <span className="text-[10px] text-[var(--color-muted)]">Risk sorted</span>
      </div>

      <div className="space-y-1.5">
        {decisions.slice(0, 3).map(d => {
          const daysLeft = daysFromDeadline(d.deadline);
          return (
            <div key={d.id} className="border border-[var(--color-border)] rounded-lg p-2.5 space-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className={`size-1.5 rounded-full shrink-0 ${urgencyDot(d.deadline)}`} />
                <span className="text-[10px] font-medium text-[var(--color-text)] flex-1 truncate">{d.title}</span>
                <span className={`text-[10px] font-mono ${riskColor(d.risk)}`}>risk +{(d.impact * 100).toFixed(0)}%</span>
              </div>
              <p className="text-[10px] text-[var(--color-muted)] line-clamp-1">{d.aiRecommendation}</p>
              <div className="flex items-center gap-2 text-[10px]">
                <span className={`px-1.5 py-0.5 rounded-full font-medium ${riskBg(d.risk)}`}>{d.risk}</span>
                {daysLeft !== undefined && (
                  <span className="text-[var(--color-muted)]">
                    {daysLeft <= 0 ? 'Overdue' : `${daysLeft}d remaining`}
                  </span>
                )}
                {d.action && (
                  <ChevronRight className="size-3 text-[var(--color-muted)] ml-auto" />
                )}
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[10px] text-[var(--color-muted)] text-center pt-0.5">
        Sorted by risk × impact × deadline
      </p>
    </div>
  );
}
