import * as React from 'react';
import { Search, Terminal, FileText, ChevronDown, ChevronUp, AlertCircle } from 'lucide-react';
import { LiveLog } from '../types';

interface AuditLogsProps {
  auditLogs: LiveLog[];
}

export function AuditLogs({ auditLogs }: AuditLogsProps) {
  const [searchTerm, setSearchTerm] = React.useState('');
  const [typeFilter, setTypeFilter] = React.useState<'ALL' | 'API_CALL' | 'DECISION' | 'SECURITY' | 'RECONFIG'>('ALL');
  const [expandedLogIdx, setExpandedLogIdx] = React.useState<number | null>(null);

  const filteredLogs = React.useMemo(() => {
    return auditLogs.filter(log => {
      const matchesSearch = log.message.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            log.department.toLowerCase().includes(searchTerm.toLowerCase());
      
      if (typeFilter === 'ALL') return matchesSearch;
      if (typeFilter === 'API_CALL') return matchesSearch && log.type === 'cost';
      if (typeFilter === 'DECISION') return matchesSearch && log.type === 'approval';
      if (typeFilter === 'SECURITY') return matchesSearch && log.type === 'security';
      if (typeFilter === 'RECONFIG') return matchesSearch && log.type === 'warning';
      return matchesSearch;
    });
  }, [auditLogs, searchTerm, typeFilter]);

  return (
    <div className="space-y-6 fade-in pb-16 select-none">

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--color-border)] pb-4">
        <div>
          <h2 className="text-xl font-heading font-bold text-[var(--color-accent)] tracking-widest uppercase flex items-center gap-2">
            <FileText className="size-5" /> Audit Logs
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)] font-mono mt-0.5">Complete event history</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-60">
            <Search className="absolute left-2.5 top-2 size-3.5 text-[var(--color-muted)]" />
            <input
              type="text"
              placeholder="Search events..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-[var(--color-surface-solid)] border border-[var(--color-border)] focus:border-[var(--color-accent)]/30 outline-none rounded pl-8 pr-3 py-1.5 text-xs text-[var(--color-text)] transition-colors font-heading"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as any)}
            className="bg-[var(--color-surface-solid)] border border-[var(--color-border)] text-[var(--color-text-secondary)] text-xs rounded px-2 py-1.5 outline-none focus:border-[var(--color-accent)]/30 font-mono"
          >
            <option value="ALL">All Events</option>
            <option value="API_CALL">API Calls</option>
            <option value="DECISION">Decisions</option>
            <option value="SECURITY">Security</option>
            <option value="RECONFIG">Warnings</option>
          </select>
        </div>
      </div>

      <div className="solid-card rounded overflow-hidden">
        <div className="bg-[var(--color-bg)] border-b border-[var(--color-border)] px-4 py-2 text-[10px] font-mono text-[var(--color-muted)] flex justify-between items-center mr-1">
          <span>Event Log</span>
          <span>{filteredLogs.length} entries</span>
        </div>

        <div className="divide-y divide-[var(--color-border)] max-h-[580px] overflow-y-auto flex flex-col pr-1">
          {filteredLogs.length === 0 ? (
            <div className="text-center py-24 text-[var(--color-muted)] font-heading">
              <AlertCircle className="size-8 text-[var(--color-muted)] block mx-auto mb-2" />
              <span className="uppercase tracking-widest text-xs font-bold text-[var(--color-muted)]">No Results</span>
              <span className="text-[10px] mt-1 text-[var(--color-muted)] block">Try adjusting your filters.</span>
            </div>
          ) : (
            filteredLogs.map((log, li) => {
              const isExpanded = expandedLogIdx === li;
              const isAlert = log.type === 'security';
              const isError = log.type === 'error' || log.type === 'warning';

              return (
                <div key={li} className="transition-all hover:bg-[var(--color-accent-bg)]">
                  <div 
                    onClick={() => setExpandedLogIdx(isExpanded ? null : li)}
                    className="flex justify-between items-center p-3.5 cursor-pointer font-mono text-xs gap-3.5 text-[var(--color-text-secondary)]"
                  >
                    <div className="flex items-center gap-3 truncate max-w-[85%] select-none">
                      <span className="text-[var(--color-muted)] font-medium font-bold select-none text-[10.5px]">[{log.timestamp}]</span>

                      <span 
                        className={`font-semibold shrink-0 uppercase tracking-wide text-[10.5px] max-w-[130px] truncate ${
                          log.color === 'rose' ? 'text-[var(--color-danger)]' :
                          log.color === 'violet' ? 'text-[var(--color-secondary)]' :
                          log.color === 'amber' ? 'text-[var(--color-warning)]' : 'text-[var(--color-accent)]'
                        }`}
                      >
                        {log.department}
                      </span>

                      <span className="text-[var(--color-muted)] select-none">&rarr;</span>

                      <p className="truncate text-[var(--color-text)]">{log.message}</p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border select-none ${
                        isAlert ? 'bg-[var(--color-danger-bg)] border-[var(--color-danger)]/30 text-[var(--color-danger)]' :
                        isError ? 'bg-[var(--color-warning-bg)] border-[var(--color-warning)]/20 text-[var(--color-warning)]' :
                        'bg-[var(--color-bg)] border-[var(--color-border)] text-[var(--color-text-secondary)]'
                      }`}>
                        {log.type.toUpperCase()}
                      </span>

                      {isExpanded ? (
                        <ChevronUp className="size-4 text-[var(--color-accent)]" />
                      ) : (
                        <ChevronDown className="size-4 text-[var(--color-muted)]" />
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="bg-[var(--color-bg)] p-4 border-t border-b border-[var(--color-border)] font-mono text-[11px] leading-relaxed select-text text-[var(--color-text-secondary)] space-y-3.5">
                      <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2">
                        <span className="text-[var(--color-muted)] text-[10px] font-bold flex items-center gap-1.5 uppercase">
                          <Terminal className="size-3.5 text-[var(--color-accent)]" /> Payload Details
                        </span>
                      </div>

                      <div className="text-[var(--color-muted)] p-3 bg-[var(--color-surface-solid)] border border-[var(--color-border)] rounded text-center text-[11px]">
                        Backend not connected. Payload data will appear here when API is integrated.
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
