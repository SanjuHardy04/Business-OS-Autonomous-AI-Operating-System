import * as React from 'react';
import { Shield, ShieldCheck, ShieldAlert, Key, AlertTriangle } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';

export function SecurityWidget({ data }: { data: DashboardSummary }) {
  const sec = data.security;
  const alertCount = sec.alerts;
  const hasAlerts = alertCount > 0;
  const hasFailedLogins = sec.failedLogins > 0;
  const configuredCount = Object.values(sec.keyStatus).filter(Boolean).length;
  const totalKeys = Object.keys(sec.keyStatus).length;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
          <Shield className="size-3.5 text-cyan-500" />
          Security
        </div>
        {hasAlerts ? (
          <span className="text-[10px] flex items-center gap-1 text-rose-500 font-medium">
            <ShieldAlert className="size-3" /> {alertCount} alert{alertCount > 1 ? 's' : ''}
          </span>
        ) : (
          <span className="text-[10px] flex items-center gap-1 text-emerald-500">
            <ShieldCheck className="size-3" /> All clear
          </span>
        )}
      </div>

      <div className="flex items-baseline gap-1.5">
        <span className={`text-2xl font-semibold ${hasAlerts ? 'text-rose-500' : 'text-emerald-500'}`}>
          {hasAlerts ? `${alertCount} alert${alertCount > 1 ? 's' : ''}` : '✅ Safe'}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5 text-[10px]">
        {Object.entries(sec.keyStatus).map(([provider, configured]) => (
          <span key={provider} className={`px-2 py-0.5 rounded-full border ${configured ? 'border-emerald-200 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400' : 'border-[var(--color-border)] text-[var(--color-muted)]'}`}>
            {configured ? '✅' : '⚪'} {provider}
          </span>
        ))}
      </div>

      {configuredCount === 0 && (
        <p className="text-xs text-[var(--color-muted)] text-center py-2">No API keys configured — add in Settings</p>
      )}

      <div className="grid grid-cols-2 gap-2 text-[10px]">
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-2">
          <span className="text-[var(--color-muted)]">Failed Logins</span>
          <p className={`font-mono font-medium ${hasFailedLogins ? 'text-rose-500' : 'text-[var(--color-text)]'}`}>{sec.failedLogins}</p>
        </div>
        <div className="bg-[var(--color-surface-secondary)] dark:bg-[#141210] rounded-lg p-2">
          <span className="text-[var(--color-muted)]">Prompt Injections</span>
          <p className="font-mono font-medium text-[var(--color-text)]">{sec.promptInjections}</p>
        </div>
      </div>

      {hasFailedLogins && (
        <div className="flex items-center gap-1 text-[10px] text-amber-500">
          <AlertTriangle className="size-3" /> Review login attempts in Security Center
        </div>
      )}
    </div>
  );
}
