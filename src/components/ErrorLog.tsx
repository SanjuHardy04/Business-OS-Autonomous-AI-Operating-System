import * as React from 'react';
import { AlertTriangle, XCircle, Search, Clock, RefreshCw, Terminal, CheckCircle2, FileText } from 'lucide-react';
import { LiveLog } from '../types';

interface ErrorLogProps {
  logs: LiveLog[];
}

export function ErrorLog({ logs }: ErrorLogProps) {
  const [severityFilter, setSeverityFilter] = React.useState<'ALL' | 'ERROR' | 'WARNING'>('ALL');
  const [searchTerm, setSearchTerm] = React.useState('');

  const errorLogs = React.useMemo(() => {
    return logs.filter(log => log.type === 'error' || log.type === 'warning');
  }, [logs]);

  const filteredLogs = React.useMemo(() => {
    return errorLogs.filter(log => {
      const matchesSearch = log.message.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            log.department.toLowerCase().includes(searchTerm.toLowerCase());
      if (severityFilter === 'ALL') return matchesSearch;
      if (severityFilter === 'ERROR') return matchesSearch && log.type === 'error';
      if (severityFilter === 'WARNING') return matchesSearch && log.type === 'warning';
      return matchesSearch;
    });
  }, [errorLogs, searchTerm, severityFilter]);

  const errorCount = errorLogs.filter(l => l.type === 'error').length;
  const warningCount = errorLogs.filter(l => l.type === 'warning').length;

  return (
    <div className="space-y-6 fade-in pb-16 select-none">

      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[var(--color-border)] pb-4 gap-3">
        <div>
          <h2 className="text-xl font-heading font-bold text-[var(--color-danger)] tracking-widest uppercase flex items-center gap-2">
            <AlertTriangle className="size-5" /> Error Logs
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)] font-mono mt-0.5">Real-time error and warning monitoring</p>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-[var(--color-surface-solid)] border border-[var(--color-border)] rounded px-3 py-1.5 text-[11px] font-mono flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <XCircle className="size-3.5 text-[var(--color-danger)]" />
              <span className="text-[var(--color-danger)] font-bold">{errorCount}</span>
              <span className="text-[var(--color-muted)]">errors</span>
            </span>
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="size-3.5 text-[var(--color-warning)]" />
              <span className="text-[var(--color-warning)] font-bold">{warningCount}</span>
              <span className="text-[var(--color-muted)]">warnings</span>
            </span>
          </div>
          <span className="text-[10px] text-[var(--color-accent)] font-mono flex items-center gap-1">
            <span className="size-1.5 bg-[var(--color-accent)] rounded-full animate-pulse" />
            Live
          </span>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex bg-[var(--color-surface-solid)] rounded-lg border border-[var(--color-border)] p-0.5">
          {(['ALL', 'ERROR', 'WARNING'] as const).map(f => (
            <button
              key={f}
              onClick={() => setSeverityFilter(f)}
              className={`text-xs font-mono px-3.5 py-1.5 rounded-md transition-colors font-medium ${
                severityFilter === f
                  ? f === 'ERROR'
                    ? 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
                    : f === 'WARNING'
                    ? 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]'
                    : 'bg-[var(--color-accent-bg)] text-[var(--color-accent)]'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-text-secondary)]'
              }`}
            >
              {f === 'ALL' ? `All (${errorLogs.length})` : f}
            </button>
          ))}
        </div>

        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-2.5 top-2 size-3.5 text-[var(--color-muted)]" />
          <input
            type="text"
            placeholder="Search errors..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-solid)] text-[var(--color-text)] placeholder:text-[var(--color-muted)] focus:outline-none focus:border-[var(--color-danger)]/40 font-mono"
          />
        </div>
      </div>

      <div className="solid-card rounded overflow-hidden">
        <div className="bg-[var(--color-bg)] border-b border-[var(--color-border)] px-4 py-2 text-[10px] font-mono text-[var(--color-muted)] flex justify-between items-center">
          <span>Event Log</span>
          <span>{filteredLogs.length} entries</span>
        </div>

        <div className="divide-y divide-[var(--color-border)] max-h-[580px] overflow-y-auto">
          {filteredLogs.length === 0 ? (
            <div className="text-center py-20 text-[var(--color-muted)] font-heading">
              <CheckCircle2 className="size-10 text-[var(--color-success)] block mx-auto mb-2" />
              <span className="text-sm font-semibold text-[var(--color-success)]">No errors or warnings</span>
              <p className="text-xs mt-1 text-[var(--color-muted)]">All systems operating normally.</p>
            </div>
          ) : (
            filteredLogs.map((log, idx) => {
              const isError = log.type === 'error';

              return (
                <div
                  key={`${log.timestamp}-${idx}`}
                  className="flex items-start gap-3 p-3.5 hover:bg-[var(--color-accent-bg)] transition-colors font-mono text-xs leading-relaxed"
                >
                  <span className={`shrink-0 mt-0.5 ${isError ? 'text-[var(--color-danger)]' : 'text-[var(--color-warning)]'}`}>
                    {isError ? <XCircle className="size-4" /> : <AlertTriangle className="size-4" />}
                  </span>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[var(--color-muted)] text-[10px] font-bold shrink-0">[{log.timestamp}]</span>
                      <span
                        className={`font-bold uppercase tracking-wide text-[10.5px] ${
                          log.color === 'rose' ? 'text-[var(--color-danger)]' :
                          log.color === 'amber' ? 'text-[var(--color-warning)]' :
                          'text-[var(--color-accent)]'
                        }`}
                      >
                        {log.department}
                      </span>
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                        isError
                          ? 'bg-[var(--color-danger-bg)] border-[var(--color-danger)]/30 text-[var(--color-danger)]'
                          : 'bg-[var(--color-warning-bg)] border-[var(--color-warning)]/20 text-[var(--color-warning)]'
                      }`}>
                        {log.type.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-[var(--color-text)] mt-1 break-words">{log.message}</p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="text-center text-[9px] font-mono text-[var(--color-muted)] pt-1 border-t border-[var(--color-border)]">
        <span className="flex items-center justify-center gap-1">
          <RefreshCw className="size-2.5" /> Auto-refreshes with live data
        </span>
      </div>
    </div>
  );
}
