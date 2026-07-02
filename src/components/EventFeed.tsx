import * as React from 'react';
import {
  Radio, Activity, RotateCcw, Trash2, RefreshCw, AlertTriangle,
  CheckCircle, XCircle, Clock, Filter, ChevronDown, ChevronRight,
  Send, Zap, Shield, DollarSign, Cpu, Database, Archive,
} from 'lucide-react';
import { api } from '../api/client';

export function EventFeed() {
  const [events, setEvents] = React.useState<any[]>([]);
  const [dlq, setDlq] = React.useState<any[]>([]);
  const [stats, setStats] = React.useState<any>({});
  const [health, setHealth] = React.useState<any>({});
  const [loading, setLoading] = React.useState(true);
  const [filterType, setFilterType] = React.useState('');
  const [filterSource, setFilterSource] = React.useState('');
  const [activeTab, setActiveTab] = React.useState<'feed' | 'dlq' | 'stats'>('feed');
  const [expanded, setExpanded] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState('');

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [e, d, s, h] = await Promise.all([
        api.events.list({ type: filterType || undefined, source: filterSource || undefined, limit: 100 }),
        api.events.dlq(50),
        api.events.stats(),
        api.events.health(),
      ]);
      setEvents(e.events);
      setDlq(d.entries);
      setStats(s);
      setHealth(h);
    } catch {
      setMessage('Failed to load event data');
    } finally {
      setLoading(false);
    }
  }, [filterType, filterSource]);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const handleReplay = async () => {
    try {
      const result = await api.events.replay();
      setMessage(`Replay complete: ${result.replayed} replayed, ${result.failed} failed`);
      setTimeout(() => setMessage(''), 4000);
    } catch {
      setMessage('Replay failed');
    }
  };

  const handleClearDlq = async () => {
    try {
      await api.events.clearDlq();
      setMessage('DLQ cleared');
      await loadAll();
      setTimeout(() => setMessage(''), 3000);
    } catch {
      setMessage('Failed to clear DLQ');
    }
  };

  const handleRetryDlq = async (id: string) => {
    try {
      await api.events.retryDlq(id);
      setMessage('Retrying DLQ entry...');
      await loadAll();
      setTimeout(() => setMessage(''), 3000);
    } catch {
      setMessage('Retry failed');
    }
  };

  const sourceIcon = (source: string) => {
    switch (source) {
      case 'system': return <Cpu className="size-3 text-[#2b6f4c] dark:text-[#4ade80]" />;
      case 'sop-engine': return <Zap className="size-3 text-amber-500" />;
      case 'governance': return <Shield className="size-3 text-violet-500" />;
      case 'priority': return <Radio className="size-3 text-blue-500" />;
      case 'backup': return <Database className="size-3 text-cyan-500" />;
      case 'founder': return <Send className="size-3 text-rose-500" />;
      default: return <Activity className="size-3 text-[#8a8075]" />;
    }
  };

  const typeColor = (type: string) => {
    if (type.startsWith('sop.')) return 'border-l-amber-400 dark:border-l-amber-600';
    if (type.startsWith('gov.') || type.startsWith('governance.')) return 'border-l-violet-400 dark:border-l-violet-600';
    if (type.startsWith('security.')) return 'border-l-rose-400 dark:border-l-rose-600';
    if (type.startsWith('finops.') || type.startsWith('finance.')) return 'border-l-emerald-400 dark:border-l-emerald-600';
    if (type.startsWith('backup.')) return 'border-l-cyan-400 dark:border-l-cyan-600';
    if (type.startsWith('system.')) return 'border-l-[#2b6f4c] dark:border-l-[#4ade80]';
    return 'border-l-[#8a8075] dark:border-l-[#87807a]';
  };

  const severityDot = (type: string) => {
    if (type.includes('error') || type.includes('incident') || type.includes('critical')) return 'bg-rose-500';
    if (type.includes('warn') || type.includes('degraded')) return 'bg-amber-500';
    if (type.includes('success') || type.includes('complete') || type.includes('approved')) return 'bg-emerald-500';
    return 'bg-[#8a8075] dark:bg-[#87807a]';
  };

  if (loading) {
    return <div className="py-24 text-center text-sm text-[#8a8075] dark:text-[#87807a]">Loading event feed...</div>;
  }

  const uniqueSources = [...new Set(events.map(e => e.source))];
  const uniqueTypes = [...new Set(events.map(e => e.type))];

  const tabs = [
    { id: 'feed' as const, label: 'Event Feed', icon: Activity },
    { id: 'dlq' as const, label: `Dead Letter Queue${dlq.length > 0 ? ` (${dlq.length})` : ''}`, icon: AlertTriangle },
    { id: 'stats' as const, label: 'Stats', icon: Archive },
  ];

  return (
    <div className="space-y-6 pt-2 select-none">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e8e4de] dark:border-[#2a2724] pb-4">
        <div>
          <h2 className="text-xl font-semibold text-[#1c1917] dark:text-[#f0ece6] tracking-tight flex items-center gap-2">
            <Radio className="size-5 text-[#2b6f4c] dark:text-[#4ade80]" />
            Universal Event System
          </h2>
          <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mt-1">
            Central event bus — every system broadcasts here, other systems listen and react
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleReplay} className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
            <RotateCcw className="size-3" /> Replay
          </button>
          <button onClick={loadAll} className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
            <RefreshCw className="size-3" /> Refresh
          </button>
        </div>
      </div>

      {message && (
        <div className="px-3 py-2 text-xs rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
          {message}
        </div>
      )}

      {health.status && (
        <div className="flex items-center gap-3 px-3 py-2 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] text-xs">
          <span className={`size-2 rounded-full ${health.status === 'healthy' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
          <span className="text-[#57534e] dark:text-[#a8a09a]">Status: <span className={`font-medium ${health.status === 'healthy' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>{health.status}</span></span>
          <span className="text-[#8a8075] dark:text-[#87807a]">·</span>
          <span className="text-[#57534e] dark:text-[#a8a09a]">{health.events?.recordCount || 0} events</span>
          <span className="text-[#8a8075] dark:text-[#87807a]">·</span>
          <span className="text-[#57534e] dark:text-[#a8a09a]">{health.events?.subs || 0} subscribers</span>
          <span className="text-[#8a8075] dark:text-[#87807a]">·</span>
          <span className="text-[#57534e] dark:text-[#a8a09a]">{health.dlq?.count || 0} DLQ</span>
          <span className="text-[#8a8075] dark:text-[#87807a]">·</span>
          <span className="text-[#57534e] dark:text-[#a8a09a]">{health.rateLimiter?.available}/{health.rateLimiter?.maxPerSecond} tokens</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[#e8e4de] dark:border-[#2a2724] pb-2">
        {tabs.map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg transition-all ${
                activeTab === tab.id
                  ? 'bg-[#2b6f4c]/5 dark:bg-[#4ade80]/5 text-[#2b6f4c] dark:text-[#4ade80] font-medium border border-[#2b6f4c]/20 dark:border-[#4ade80]/20'
                  : 'text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210]'
              }`}
            >
              <Icon className="size-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'feed' && (
        <>
          {/* Filters */}
          <div className="flex gap-2 flex-wrap">
            <div className="relative">
              <Filter className="absolute left-2 top-1/2 -translate-y-1/2 size-3 text-[#8a8075] dark:text-[#87807a]" />
              <select
                value={filterType}
                onChange={e => setFilterType(e.target.value)}
                className="pl-7 pr-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg bg-white dark:bg-[#1c1917] text-[#57534e] dark:text-[#a8a09a] focus:outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80] appearance-none cursor-pointer"
              >
                <option value="">All types</option>
                {uniqueTypes.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="relative">
              <Cpu className="absolute left-2 top-1/2 -translate-y-1/2 size-3 text-[#8a8075] dark:text-[#87807a]" />
              <select
                value={filterSource}
                onChange={e => setFilterSource(e.target.value)}
                className="pl-7 pr-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg bg-white dark:bg-[#1c1917] text-[#57534e] dark:text-[#a8a09a] focus:outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80] appearance-none cursor-pointer"
              >
                <option value="">All sources</option>
                {uniqueSources.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>

          {/* Event list */}
          <div className="space-y-1">
            {events.length === 0 ? (
              <div className="text-center py-16 text-sm text-[#8a8075] dark:text-[#87807a]">
                <Radio className="size-8 mx-auto mb-2 opacity-30" />
                <p>No events yet</p>
                <p className="text-[10px] mt-1">Publish an event to see it here</p>
              </div>
            ) : (
              events.map(event => (
                <div key={event.id} className={`border border-[#e8e4de] dark:border-[#2a2724] rounded-lg bg-white dark:bg-[#1c1917] border-l-2 ${typeColor(event.type)}`}>
                  <button
                    onClick={() => setExpanded(expanded === event.id ? null : event.id)}
                    className="w-full flex items-center justify-between px-3 py-2 hover:bg-[#f8f6f2]/50 dark:hover:bg-[#141210]/50 rounded-lg transition-all"
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-0 text-left">
                      {expanded === event.id ? <ChevronDown className="size-3.5 text-[#8a8075]" /> : <ChevronRight className="size-3.5 text-[#8a8075]" />}
                      <span className={`size-1.5 rounded-full ${severityDot(event.type)}`} />
                      {sourceIcon(event.source)}
                      <span className="text-xs font-mono text-[#2b6f4c] dark:text-[#4ade80]">#{event.seq}</span>
                      <span className="text-xs font-medium text-[#1c1917] dark:text-[#f0ece6]">{event.type}</span>
                      <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">from {event.source}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-[#8a8075] dark:text-[#87807a]">
                      {event.idempotencyKey && <span className="text-[9px] px-1 py-0.5 rounded bg-[#f1ede8] dark:bg-[#2a2724]">idempotent</span>}
                      {event.depth > 0 && <span className="text-[9px] px-1 py-0.5 rounded bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400">depth {event.depth}</span>}
                      <span>{new Date(event.timestamp).toLocaleTimeString()}</span>
                    </div>
                  </button>

                  {expanded === event.id && (
                    <div className="border-t border-[#e8e4de] dark:border-[#2a2724] px-3 py-2 bg-[#f8f6f2]/30 dark:bg-[#141210]/30 space-y-1.5 text-xs">
                      <div className="flex items-center gap-2 text-[#57534e] dark:text-[#a8a09a]">
                        <span className="font-medium text-[#1c1917] dark:text-[#f0ece6]">ID:</span>
                        <code className="font-mono text-[10px]">{event.id}</code>
                      </div>
                      <div className="flex items-center gap-2 text-[#57534e] dark:text-[#a8a09a]">
                        <span className="font-medium text-[#1c1917] dark:text-[#f0ece6]">Timestamp:</span>
                        {new Date(event.timestamp).toLocaleString()}
                      </div>
                      {Object.keys(event.payload || {}).length > 0 && (
                        <div>
                          <span className="font-medium text-[#1c1917] dark:text-[#f0ece6]">Payload:</span>
                          <pre className="mt-1 p-2 rounded-lg bg-[#f1ede8] dark:bg-[#2a2724] text-[10px] font-mono overflow-x-auto text-[#57534e] dark:text-[#a8a09a]">
                            {JSON.stringify(event.payload, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </>
      )}

      {activeTab === 'dlq' && (
        <div>
          {dlq.length > 0 && (
            <div className="flex justify-end mb-3">
              <button onClick={handleClearDlq} className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-rose-200 dark:border-rose-500/30 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/10 transition-all">
                <Trash2 className="size-3" /> Clear All
              </button>
            </div>
          )}

          {dlq.length === 0 ? (
            <div className="text-center py-16 text-sm text-[#8a8075] dark:text-[#87807a]">
              <CheckCircle className="size-8 mx-auto mb-2 text-emerald-500" />
              <p className="font-medium text-emerald-600 dark:text-emerald-400">No Dead Letters</p>
              <p className="text-[10px] mt-1">All events delivered successfully</p>
            </div>
          ) : (
            <div className="space-y-1">
              {dlq.map((entry: any) => (
                <div key={`${entry.eventId}-${entry.subscriptionId}`} className="border border-rose-200 dark:border-rose-500/30 rounded-lg bg-white dark:bg-[#1c1917] px-3 py-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <XCircle className="size-3.5 text-rose-500" />
                      <span className="text-xs font-medium text-[#1c1917] dark:text-[#f0ece6]">{entry.event?.type || entry.eventId}</span>
                      <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">→ sub: {entry.subscriptionId?.slice(0, 12)}...</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">{new Date(entry.timestamp).toLocaleTimeString()}</span>
                      <button onClick={() => handleRetryDlq(entry.eventId)} className="flex items-center gap-1 px-2 py-1 text-[10px] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
                        <RefreshCw className="size-2.5" /> Retry
                      </button>
                    </div>
                  </div>
                  <div className="mt-1 text-[10px] text-rose-600 dark:text-rose-400 font-mono">{entry.error}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'stats' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard label="Total Events" value={stats.totalEvents || 0} icon={Activity} color="text-blue-500" />
          <StatCard label="Subscribers" value={stats.totalSubs || 0} icon={Radio} color="text-[#2b6f4c] dark:text-[#4ade80]" />
          <StatCard label="DLQ Entries" value={stats.dlqCount || 0} icon={AlertTriangle} color={stats.dlqCount > 0 ? 'text-rose-500' : 'text-[#8a8075]'} />
          <StatCard label="Rate Limit" value={`${health.rateLimiter?.available || 0}/${health.rateLimiter?.maxPerSecond || 200}/s`} icon={Zap} color="text-amber-500" />

          {stats.oldestEvent && (
            <div className="col-span-2 px-3 py-2 border border-[#e8e4de] dark:border-[#2a2724] rounded-xl bg-white dark:bg-[#1c1917] text-xs text-[#57534e] dark:text-[#a8a09a]">
              <span className="font-medium text-[#1c1917] dark:text-[#f0ece6]">Oldest event:</span> {new Date(stats.oldestEvent).toLocaleString()}
            </div>
          )}
          {stats.newestEvent && (
            <div className="col-span-2 px-3 py-2 border border-[#e8e4de] dark:border-[#2a2724] rounded-xl bg-white dark:bg-[#1c1917] text-xs text-[#57534e] dark:text-[#a8a09a]">
              <span className="font-medium text-[#1c1917] dark:text-[#f0ece6]">Newest event:</span> {new Date(stats.newestEvent).toLocaleString()}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, icon: Icon, color }: { label: string; value: string | number; icon: React.ComponentType<{ className?: string }>; color: string }) {
  return (
    <div className="border border-[#e8e4de] dark:border-[#2a2724] rounded-xl bg-white dark:bg-[#1c1917] px-3 py-2.5">
      <div className="flex items-center gap-2 mb-1">
        <Icon className={`size-3.5 ${color}`} />
        <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">{label}</span>
      </div>
      <div className="text-base font-bold text-[#1c1917] dark:text-[#f0ece6]">{value}</div>
    </div>
  );
}
