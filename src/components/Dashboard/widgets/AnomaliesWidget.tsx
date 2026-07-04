import * as React from 'react';
import { Activity, AlertTriangle, AlertOctagon, Info, Eye } from 'lucide-react';
import type { DashboardSummary } from '../../../../server/dashboard/types';

const severityIcon = (s: string) => {
  switch (s) {
    case 'critical': return <AlertOctagon className="size-3 text-rose-500" />;
    case 'warning': return <AlertTriangle className="size-3 text-amber-500" />;
    default: return <Info className="size-3 text-cyan-500" />;
  }
};

const severityBg = (s: string) => {
  switch (s) {
    case 'critical': return 'bg-rose-50/50 dark:bg-rose-950/10 border-rose-200 dark:border-rose-500/20';
    case 'warning': return 'bg-amber-50/50 dark:bg-amber-950/10 border-amber-200 dark:border-amber-500/20';
    default: return 'bg-[var(--color-surface-secondary)] dark:bg-[#141210] border-[var(--color-border)]';
  }
};

export function AnomaliesWidget({ data }: { data: DashboardSummary }) {
  const anomalies = data.anomalies;
  const criticalCount = anomalies.filter(a => a.severity === 'critical').length;
  const warningCount = anomalies.filter(a => a.severity === 'warning').length;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">
          <Activity className="size-3.5 text-rose-500" />
          Anomalies
        </div>
        {anomalies.length > 0 ? (
          <span className="text-[10px] flex items-center gap-1 font-medium">
            {criticalCount > 0 && <span className="text-rose-500">{criticalCount} critical</span>}
            {warningCount > 0 && <span className="text-amber-500 ml-1">{warningCount} warnings</span>}
          </span>
        ) : (
          <span className="text-[10px] text-emerald-500">✅ No anomalies</span>
        )}
      </div>

      <div className="flex items-baseline gap-1.5">
        <span className={`text-2xl font-semibold ${criticalCount > 0 ? 'text-rose-500' : warningCount > 0 ? 'text-amber-500' : 'text-emerald-500'}`}>
          {anomalies.length > 0 ? `${anomalies.length} anomaly${anomalies.length !== 1 ? 'ies' : 'y'}` : 'Normal'}
        </span>
      </div>

      {anomalies.length > 0 ? (
        <div className="space-y-1">
          {anomalies.slice(0, 5).map(a => (
            <div key={a.id} className={`flex items-center gap-1.5 text-[10px] p-1.5 rounded-lg border ${severityBg(a.severity)}`}>
              {severityIcon(a.severity)}
              <span className="text-[var(--color-text)] truncate flex-1">{a.message}</span>
              <span className={`text-[10px] ${a.severity === 'critical' ? 'text-rose-500' : a.severity === 'warning' ? 'text-amber-500' : 'text-[var(--color-muted)]'}`}>
                {a.severity}
              </span>
            </div>
          ))}
          {anomalies.length > 5 && (
            <p className="text-[10px] text-[var(--color-muted)] text-center">+{anomalies.length - 5} more</p>
          )}
        </div>
      ) : (
        <p className="text-xs text-[var(--color-muted)] text-center py-4"><Eye className="size-3 inline mr-1" />No anomalies detected</p>
      )}
    </div>
  );
}
