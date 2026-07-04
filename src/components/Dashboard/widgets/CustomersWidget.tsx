import * as React from 'react';
import { Smile, Ticket, Clock } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';

export function CustomersWidget({ data }: { data: DashboardSummary }) {
  const c = data.customers;
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
        <Smile className="size-3.5 text-emerald-500" />
        Customers
      </div>
      <div className="grid grid-cols-2 gap-1.5 text-[10px]">
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">CSAT</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{(c.csat * 5).toFixed(1)} / 5</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)]">NPS</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{c.nps.toFixed(0)}</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)] flex items-center gap-0.5">
            <Ticket className="size-2.5" /> Tickets
          </span>
          <p className="font-mono font-medium text-[var(--color-text)]">{c.tickets.toLocaleString()}</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1.5">
          <span className="text-[var(--color-muted)] flex items-center gap-0.5">
            <Clock className="size-2.5" /> Response
          </span>
          <p className="font-mono font-medium text-[var(--color-text)]">{c.responseTime.toFixed(0)}m</p>
        </div>
      </div>
    </div>
  );
}
