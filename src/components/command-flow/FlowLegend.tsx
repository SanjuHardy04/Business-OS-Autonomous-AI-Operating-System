import * as React from 'react';
import { Zap } from 'lucide-react';

export function FlowLegend() {
  return (
    <div className="solid-card rounded-xl p-4 mt-6">
      <h3 className="font-heading font-bold text-[var(--color-text)] text-xs mb-3 uppercase tracking-wider flex items-center gap-1.5">
        <Zap className="size-3.5 text-[var(--color-accent)]" />
        Communication Flow
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-[10px] font-mono text-[var(--color-text-secondary)]">
        <div className="flex items-start gap-2">
          <span className="size-2 rounded-full bg-[var(--color-accent)] shrink-0 mt-0.5" />
          <span>Orchestrator → Head: strategy commands, budget allocation, priority routing</span>
        </div>
        <div className="flex items-start gap-2">
          <span className="size-2 rounded-full bg-[var(--color-secondary)] shrink-0 mt-0.5" />
          <span>Head → Workers: task delegation, model assignment, context handoff</span>
        </div>
        <div className="flex items-start gap-2">
          <span className="size-2 rounded-full bg-[var(--color-warning)] shrink-0 mt-0.5" />
          <span>Workers → Head: status reports, task completion, escalation triggers</span>
        </div>
        <div className="flex items-start gap-2">
          <span className="size-2 rounded-full bg-[var(--color-success)] shrink-0 mt-0.5" />
          <span>Heads → Orchestrator: aggregated KPIs, cross-dept coordination, risk alerts</span>
        </div>
      </div>
    </div>
  );
}
