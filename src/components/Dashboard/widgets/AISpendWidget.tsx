import * as React from 'react';
import { Cpu, AlertTriangle } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';

function formatCurrency(n: number): string {
  return n >= 1000 ? `$${(n / 1000).toFixed(1)}K` : `$${n.toFixed(0)}`;
}

function BudgetBar({ spent, budget, name }: { spent: number; budget: number; name: string }) {
  const pct = budget > 0 ? Math.min((spent / budget) * 100, 100) : 0;
  const isOver = budget > 0 && spent > budget;
  const isNear = budget > 0 && spent / budget > 0.9 && spent <= budget;
  const barColor = isOver ? 'bg-rose-500' : isNear ? 'bg-amber-500' : 'bg-emerald-500';

  return (
    <div className="space-y-0.5">
      <div className="flex justify-between text-[10px]">
        <span className="text-[var(--color-muted)] truncate max-w-[100px]">{name}</span>
        <span className={isOver ? 'text-rose-500 font-medium' : isNear ? 'text-amber-500' : 'text-[var(--color-muted)]'}>
          {formatCurrency(spent)}/{formatCurrency(budget)}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
        <div className={`h-full rounded-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function AISpendWidget({ data }: { data: DashboardSummary }) {
  const ai = data.aiSpend;
  const budgetAgents = ai.byAgent.filter(a => a.budget > 0);
  const overLimit = budgetAgents.filter(a => a.spend > a.budget);
  const exceededCount = overLimit.length;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
          <Cpu className="size-3.5 text-violet-500" />
          AI Spending
        </div>
        {exceededCount > 0 ? (
          <span className="text-[10px] flex items-center gap-1 text-rose-500 font-medium">
            <AlertTriangle className="size-3" /> {exceededCount} over budget
          </span>
        ) : (
          <span className="text-[10px] text-emerald-500">✅ On budget</span>
        )}
      </div>

      {data.stale && <div className="text-[10px] text-amber-500">⚠️ Data may be stale</div>}

      <div className="flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold text-[var(--color-text)]">{formatCurrency(ai.total)}</span>
        <span className="text-[10px] text-[var(--color-muted)]">today</span>
      </div>

      {ai.byProvider && Object.keys(ai.byProvider).length > 0 && (
        <div className="flex gap-2 text-[10px]">
          {Object.entries(ai.byProvider).map(([provider, amount]) => (
            <span key={provider} className={`px-2 py-0.5 rounded-full border ${amount > 0 ? 'border-violet-200 dark:border-violet-500/30 text-violet-600 dark:text-violet-400' : 'border-[var(--color-border)] text-[var(--color-muted)]'}`}>
              {provider}: {formatCurrency(amount as number)}
            </span>
          ))}
        </div>
      )}

      {budgetAgents.length > 0 && (
        <div className="space-y-1.5 pt-1">
          {budgetAgents.slice(0, 5).map(a => (
            <BudgetBar key={a.id} name={a.name} spent={a.spend} budget={a.budget} />
          ))}
          {budgetAgents.length > 5 && (
            <p className="text-[10px] text-[var(--color-muted)] text-center">+{budgetAgents.length - 5} more agents</p>
          )}
        </div>
      )}

      {ai.byAgent.length === 0 && (
        <p className="text-xs text-[var(--color-muted)] text-center py-4">No agent spend data yet</p>
      )}
    </div>
  );
}
