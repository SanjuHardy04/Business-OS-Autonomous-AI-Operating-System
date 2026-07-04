import * as React from 'react';
import { Bot, Play, Pause, Skull, AlertTriangle, WifiOff } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';

export function AgentsWidget({ data }: { data: DashboardSummary }) {
  const a = data.agents;
  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
        <Bot className="size-3.5 text-indigo-500" />
        Agent Performance
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-lg font-semibold text-[var(--color-text)]">{a.active}/{a.total}</span>
        <span className="text-[10px] text-[var(--color-muted)]">agents active</span>
      </div>
      <div className="grid grid-cols-5 gap-1 text-[10px]">
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1 text-center">
          <Play className="size-2.5 mx-auto text-emerald-500" />
          <p className="font-mono font-medium text-[var(--color-text)]">{a.active}</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1 text-center">
          <Pause className="size-2.5 mx-auto text-amber-500" />
          <p className="font-mono font-medium text-[var(--color-text)]">{a.paused}</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1 text-center">
          <Skull className="size-2.5 mx-auto text-rose-500" />
          <p className="font-mono font-medium text-[var(--color-text)]">{a.killed}</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1 text-center">
          <AlertTriangle className="size-2.5 mx-auto text-rose-500" />
          <p className="font-mono font-medium text-[var(--color-text)]">{a.error}</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-1 text-center">
          <WifiOff className="size-2.5 mx-auto text-[var(--color-muted)]" />
          <p className="font-mono font-medium text-[var(--color-text)]">{a.offline}</p>
        </div>
      </div>

      {a.list.length > 0 && (
        <div className="space-y-1">
          {a.list.slice(0, 4).map(agent => (
            <div key={agent.id} className="flex items-center justify-between text-[10px] p-1.5 rounded-lg bg-[var(--color-surface-secondary)] dark:bg-[#141210]">
              <div className="flex items-center gap-1 truncate max-w-[100px]">
                <span className={`size-1.5 rounded-full ${agent.status === 'active' ? 'bg-emerald-500' : agent.status === 'error' ? 'bg-rose-500' : 'bg-amber-500'}`} />
                <span className="text-[var(--color-text)] truncate">{agent.name}</span>
              </div>
              <span className="text-[var(--color-muted)]">{(agent.successRate * 100).toFixed(0)}%</span>
            </div>
          ))}
        </div>
      )}

      {a.list.length === 0 && (
        <p className="text-xs text-[var(--color-muted)] text-center py-1">No agents deployed</p>
      )}
    </div>
  );
}
