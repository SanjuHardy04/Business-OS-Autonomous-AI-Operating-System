import * as React from 'react';
import { DollarSign, TrendingUp, TrendingDown } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';

function formatCurrency(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}K` : n.toFixed(0);
}

function Sparkline({ data, className }: { data: number[]; className?: string }) {
  if (data.length < 2) return null;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const w = 60;
  const h = 20;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - ((v - min) / range) * h}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={`h-5 w-full max-w-[60px] ${className ?? ''}`} preserveAspectRatio="none">
      <polyline fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" points={pts} />
    </svg>
  );
}

export function RevenueWidget({ data }: { data: DashboardSummary }) {
  const r = data.revenue;
  const growth = r.growth;
  const isPositive = growth >= 0;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
          <DollarSign className="size-3.5 text-emerald-500" />
          Revenue
        </div>
        <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${r.source.type === 'manual' ? 'bg-amber-100 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400' : 'bg-emerald-100 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400'}`}>
          {r.source.type === 'manual' ? '📝 Manual' : r.source.type === 'webhook' ? '💳 Stripe' : '🧮 Calculated'}
        </span>
      </div>

      {data.stale && (
        <div className="text-[10px] text-amber-500 flex items-center gap-1">⚠️ Data may be stale</div>
      )}

      <div className="flex items-baseline gap-1.5">
        <span className="text-2xl font-semibold text-[var(--color-text)]">${formatCurrency(r.mrr)}</span>
        <span className="text-[10px] text-[var(--color-muted)]">MRR</span>
      </div>

      <div className="flex items-center gap-3 text-xs">
        <span className="text-[var(--color-muted)]">ARR <strong className="text-[var(--color-text)]">${formatCurrency(r.arr)}</strong></span>
        <span className={`flex items-center gap-0.5 ${isPositive ? 'text-emerald-500' : 'text-rose-500'}`}>
          {isPositive ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
          {isPositive ? '+' : ''}{Math.round(growth * 100)}% MoM
        </span>
      </div>

      {r.mrr > 0 && (
        <Sparkline data={[r.mrr * 0.9, r.mrr * 0.92, r.mrr * 0.88, r.mrr * 0.95, r.mrr * 0.97, r.mrr * 0.93, r.mrr]} className="text-emerald-500/50" />
      )}
    </div>
  );
}
