import * as React from 'react';
import { useState, useEffect, useCallback } from 'react';
import { Search, Loader2, AlertTriangle, Activity, ArrowRight, Clock, CheckCircle, XCircle, ChevronDown, ChevronRight, BarChart3, List, Filter } from 'lucide-react';
import { api } from '../api/client';

interface SpanSummary {
  spanId: string;
  traceId: string;
  parentSpanId?: string;
  name: string;
  kind: string;
  status: string;
  startTime: string;
  durationMs?: number;
  serviceName: string;
  spanDepth: number;
  attributes: Record<string, unknown>;
  events: { name: string; timestamp: string; attributes: Record<string, unknown> }[];
  errorMessage?: string;
}

interface TraceSummary {
  traceId: string;
  startTime: string;
  endTime?: string;
  spanCount: number;
  errorCount: number;
  totalDurationMs?: number;
  status: string;
  serviceNames: string[];
}

export function TraceViewer() {
  const [view, setView] = useState<'list' | 'detail'>('list');
  const [traces, setTraces] = useState<TraceSummary[]>([]);
  const [totalTraces, setTotalTraces] = useState(0);
  const [selectedTrace, setSelectedTrace] = useState<TraceSummary | null>(null);
  const [spans, setSpans] = useState<SpanSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [serviceFilter, setServiceFilter] = useState('');
  const [traceIdInput, setTraceIdInput] = useState('');
  const [detailLoading, setDetailLoading] = useState(false);
  const [expandedSpans, setExpandedSpans] = useState<Set<string>>(new Set());
  const [spanFilter, setSpanFilter] = useState('');
  const [traceStatus, setTraceStatus] = useState<any>(null);

  const fetchTraces = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api.observability.traces({
        status: statusFilter || undefined,
        serviceName: serviceFilter || undefined,
        limit: 50,
      });
      setTraces(result.traces as TraceSummary[]);
      setTotalTraces(result.total);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, serviceFilter]);

  const fetchTraceStatus = useCallback(async () => {
    try {
      const result = await api.observability.traceStatus();
      setTraceStatus(result.status);
    } catch {}
  }, []);

  useEffect(() => {
    fetchTraces();
    fetchTraceStatus();
  }, [fetchTraces, fetchTraceStatus]);

  const openTrace = async (traceId: string) => {
    setDetailLoading(true);
    setError(null);
    try {
      const result = await api.observability.trace(traceId);
      if (result.trace) {
        setSelectedTrace(result.trace);
        setSpans((result.spans || []).sort((a: SpanSummary, b: SpanSummary) =>
          new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
        ));
        setView('detail');
      } else if (result.source === 'legacy') {
        setSelectedTrace({
          traceId: traceId,
          startTime: new Date().toISOString(),
          spanCount: result.totalEntries,
          errorCount: 0,
          status: 'unknown',
          serviceNames: ['legacy'],
        });
        setSpans([]);
        setView('detail');
      } else {
        setError('Trace not found');
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const lookupTraceById = () => {
    if (traceIdInput.trim()) openTrace(traceIdInput.trim());
  };

  const toggleSpanExpand = (spanId: string) => {
    const next = new Set(expandedSpans);
    if (next.has(spanId)) next.delete(spanId);
    else next.add(spanId);
    setExpandedSpans(next);
  };

  const getSpanDepth = (span: SpanSummary): number => {
    return span.spanDepth || 0;
  };

  const getWaterfallPosition = (span: SpanSummary, traceStart: number, traceDuration: number): { left: number; width: number } => {
    const spanStart = new Date(span.startTime).getTime();
    const spanDuration = span.durationMs || 1;
    const left = ((spanStart - traceStart) / traceDuration) * 100;
    const width = (spanDuration / traceDuration) * 100;
    return {
      left: Math.max(0, Math.min(99, left)),
      width: Math.max(0.5, Math.min(99 - left, width)),
    };
  };

  const statusIcon = (status: string) => {
    switch (status) {
      case 'OK': return <CheckCircle className="size-3.5 text-emerald-500" />;
      case 'ERROR': return <XCircle className="size-3.5 text-red-500" />;
      default: return <Clock className="size-3.5 text-gray-400" />;
    }
  };

  const formatDuration = (ms?: number) => {
    if (ms === undefined || ms === null) return '-';
    if (ms < 1) return '<1ms';
    if (ms < 1000) return `${ms.toFixed(1)}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  const filteredSpans = spans.filter(s => {
    if (!spanFilter) return true;
    const q = spanFilter.toLowerCase();
    return s.name.toLowerCase().includes(q) || s.spanId.includes(q) || s.serviceName.toLowerCase().includes(q);
  });

  const traceStartMs = selectedTrace ? new Date(selectedTrace.startTime).getTime() : 0;
  const traceDurationMs = selectedTrace?.totalDurationMs || (spans.length > 0 ? Math.max(...spans.map(s => (s.durationMs || 0) + (new Date(s.startTime).getTime() - traceStartMs))) : 1);

  if (view === 'detail' && selectedTrace) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={() => { setView('list'); setSelectedTrace(null); setSpans([]); }} className="text-sm text-emerald-600 hover:text-emerald-700">
              ← Back to Traces
            </button>
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Trace Detail</h2>
          </div>
          {detailLoading && <Loader2 className="size-4 animate-spin text-emerald-600" />}
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
          <div className="flex flex-wrap gap-4 text-sm">
            <div>
              <span className="text-gray-500">Trace ID</span>
              <p className="font-mono text-xs text-gray-900 dark:text-gray-100 mt-0.5 break-all">{selectedTrace.traceId}</p>
            </div>
            <div>
              <span className="text-gray-500">Status</span>
              <p className="flex items-center gap-1 mt-0.5">{statusIcon(selectedTrace.status)} <span className="font-medium">{selectedTrace.status}</span></p>
            </div>
            <div>
              <span className="text-gray-500">Spans</span>
              <p className="font-medium text-gray-900 dark:text-gray-100 mt-0.5">{selectedTrace.spanCount}</p>
            </div>
            <div>
              <span className="text-gray-500">Errors</span>
              <p className={`font-medium mt-0.5 ${selectedTrace.errorCount > 0 ? 'text-red-600' : 'text-gray-900 dark:text-gray-100'}`}>{selectedTrace.errorCount}</p>
            </div>
            <div>
              <span className="text-gray-500">Duration</span>
              <p className="font-medium text-gray-900 dark:text-gray-100 mt-0.5">{formatDuration(traceDurationMs)}</p>
            </div>
            <div>
              <span className="text-gray-500">Services</span>
              <p className="font-medium text-gray-900 dark:text-gray-100 mt-0.5">{selectedTrace.serviceNames.join(', ') || '-'}</p>
            </div>
          </div>
        </div>

        {/* Waterfall */}
        {spans.length > 0 && (
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-gray-500 uppercase">Waterfall</h3>
              <input
                type="text"
                value={spanFilter}
                onChange={e => setSpanFilter(e.target.value)}
                placeholder="Filter spans..."
                className="w-48 px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-gray-100"
              />
            </div>
            <div className="overflow-x-auto">
              <div className="min-w-[600px]">
                {/* Timeline header */}
                <div className="flex border-b border-gray-100 dark:border-gray-700/50 bg-gray-50 dark:bg-gray-900/30">
                  <div className="w-[300px] shrink-0 px-4 py-2 text-xs font-medium text-gray-500">Span</div>
                  <div className="flex-1 px-4 py-2 text-xs font-medium text-gray-500">Timeline</div>
                  <div className="w-24 shrink-0 px-4 py-2 text-xs font-medium text-gray-500 text-right">Duration</div>
                </div>

                {filteredSpans.map(span => {
                  const depth = getSpanDepth(span);
                  const pos = getWaterfallPosition(span, traceStartMs, traceDurationMs);
                  const isExpanded = expandedSpans.has(span.spanId);
                  return (
                    <div key={span.spanId} className="border-b border-gray-100 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/20">
                      <div className="flex items-center">
                        <div className="w-[300px] shrink-0 flex items-center gap-1 px-4 py-2">
                          <button onClick={() => toggleSpanExpand(span.spanId)} className="shrink-0 text-gray-400 hover:text-gray-600">
                            {isExpanded ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
                          </button>
                          <div className="flex items-center gap-1.5 min-w-0">
                            {statusIcon(span.status)}
                            <span className="text-xs font-mono text-gray-900 dark:text-gray-100 truncate" style={{ marginLeft: `${depth * 12}px` }}>
                              {span.name}
                            </span>
                          </div>
                        </div>
                        <div className="flex-1 px-4 py-2 relative h-8">
                          <div
                            className={`absolute top-2.5 h-3 rounded-full ${span.status === 'ERROR' ? 'bg-red-400' : span.status === 'OK' ? 'bg-emerald-400' : 'bg-gray-300 dark:bg-gray-600'}`}
                            style={{ left: `${pos.left}%`, width: `${Math.max(pos.width, 0.5)}%` }}
                            title={`${span.name}: ${formatDuration(span.durationMs)}`}
                          />
                        </div>
                        <div className="w-24 shrink-0 px-4 py-2 text-xs text-right text-gray-600 dark:text-gray-400 font-mono">
                          {formatDuration(span.durationMs)}
                        </div>
                      </div>

                      {/* Expanded details */}
                      {isExpanded && (
                        <div className="px-8 pb-3 space-y-2 text-xs">
                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <span className="text-gray-500">Span ID</span>
                              <p className="font-mono text-gray-900 dark:text-gray-100">{span.spanId}</p>
                            </div>
                            <div>
                              <span className="text-gray-500">Kind</span>
                              <p className="text-gray-900 dark:text-gray-100">{span.kind}</p>
                            </div>
                            <div>
                              <span className="text-gray-500">Service</span>
                              <p className="text-gray-900 dark:text-gray-100">{span.serviceName}</p>
                            </div>
                            <div>
                              <span className="text-gray-500">Start Time</span>
                              <p className="text-gray-900 dark:text-gray-100">{new Date(span.startTime).toLocaleString()}</p>
                            </div>
                            <div>
                              <span className="text-gray-500">Depth</span>
                              <p className="text-gray-900 dark:text-gray-100">{span.spanDepth}</p>
                            </div>
                            {span.parentSpanId && (
                              <div>
                                <span className="text-gray-500">Parent</span>
                                <p className="font-mono text-gray-900 dark:text-gray-100 text-[10px]">{span.parentSpanId}</p>
                              </div>
                            )}
                          </div>

                          {span.errorMessage && (
                            <div className="p-2 bg-red-50 dark:bg-red-900/20 rounded text-red-700 dark:text-red-300">
                              {span.errorMessage}
                            </div>
                          )}

                          {/* Attributes */}
                          {Object.keys(span.attributes).length > 0 && (
                            <div>
                              <span className="text-gray-500 font-medium">Attributes</span>
                              <pre className="mt-0.5 bg-gray-50 dark:bg-gray-900/50 p-2 rounded overflow-x-auto text-[10px] text-gray-700 dark:text-gray-300">
                                {JSON.stringify(span.attributes, null, 1)}
                              </pre>
                            </div>
                          )}

                          {/* Events */}
                          {span.events.length > 0 && (
                            <div>
                              <span className="text-gray-500 font-medium">Events ({span.events.length})</span>
                              {span.events.map((evt, i) => (
                                <div key={i} className="mt-0.5 p-1.5 bg-gray-50 dark:bg-gray-900/30 rounded">
                                  <div className="flex items-center gap-2">
                                    <Activity className="size-3 text-gray-400" />
                                    <span className="font-medium text-gray-900 dark:text-gray-100">{evt.name}</span>
                                    <span className="text-gray-400">{new Date(evt.timestamp).toLocaleTimeString()}</span>
                                  </div>
                                  {Object.keys(evt.attributes).length > 0 && (
                                    <pre className="mt-0.5 text-[10px] text-gray-500 overflow-x-auto">{JSON.stringify(evt.attributes, null, 1)}</pre>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {spans.length === 0 && !detailLoading && (
          <div className="p-8 text-center text-gray-400 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
            <p className="text-sm">{selectedTrace.status === 'unknown' ? 'Legacy trace — no span data available' : 'No spans found for this trace'}</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="size-5 text-emerald-600" />
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Distributed Tracing</h2>
          {traceStatus && (
            <span className="text-[10px] text-gray-500">
              {traceStatus.spansInMemory} spans in memory, {traceStatus.activeSpanCount} active, {traceStatus.traceCount} traces
            </span>
          )}
        </div>
      </div>

      {/* Trace ID Lookup */}
      <div className="flex items-center gap-3">
        <input
          type="text"
          value={traceIdInput}
          onChange={e => setTraceIdInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && lookupTraceById()}
          placeholder="Lookup trace by ID..."
          className="flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100"
        />
        <button onClick={lookupTraceById} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm flex items-center gap-1.5">
          <Search className="size-4" /> Search
        </button>
        <button onClick={fetchTraces} className="px-4 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 rounded-lg text-sm">
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="px-2 py-1.5 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-gray-100">
          <option value="">All Statuses</option>
          <option value="OK">OK</option>
          <option value="ERROR">Error</option>
          <option value="UNSET">Unset</option>
        </select>
        <input
          type="text"
          value={serviceFilter}
          onChange={e => setServiceFilter(e.target.value)}
          placeholder="Service filter..."
          className="px-2 py-1.5 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs text-gray-900 dark:text-gray-100 w-40"
        />
        <span className="text-xs text-gray-500">{totalTraces} traces total</span>
      </div>

      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg flex items-center gap-2 text-sm text-red-700 dark:text-red-300">
          <AlertTriangle className="size-4 shrink-0" /> {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-32">
          <Loader2 className="size-6 animate-spin text-emerald-600" />
        </div>
      ) : traces.length === 0 ? (
        <div className="p-8 text-center text-gray-400 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
          <Search className="size-8 mx-auto mb-2 opacity-50" />
          <p className="text-sm">No traces found. Make some API requests to generate spans.</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-gray-900/50">
                <tr>
                  <th className="text-left px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Trace ID</th>
                  <th className="text-left px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Status</th>
                  <th className="text-right px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Spans</th>
                  <th className="text-right px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Errors</th>
                  <th className="text-right px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Duration</th>
                  <th className="text-left px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Services</th>
                  <th className="text-left px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700/50">
                {traces.map(t => (
                  <tr key={t.traceId} onClick={() => openTrace(t.traceId)} className="hover:bg-gray-50 dark:hover:bg-gray-700/30 cursor-pointer">
                    <td className="px-4 py-2.5 font-mono text-xs text-gray-900 dark:text-gray-100">{t.traceId.slice(0, 16)}...</td>
                    <td className="px-4 py-2.5">
                      <span className="flex items-center gap-1">{statusIcon(t.status)} <span className="text-xs">{t.status}</span></span>
                    </td>
                    <td className="px-4 py-2.5 text-right text-gray-600 dark:text-gray-400">{t.spanCount}</td>
                    <td className={`px-4 py-2.5 text-right ${t.errorCount > 0 ? 'text-red-600' : 'text-gray-600 dark:text-gray-400'}`}>{t.errorCount}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-gray-900 dark:text-gray-100 text-xs">{formatDuration(t.totalDurationMs)}</td>
                    <td className="px-4 py-2.5 text-xs text-gray-600 dark:text-gray-400">{t.serviceNames.slice(0, 2).join(', ')}{t.serviceNames.length > 2 ? '...' : ''}</td>
                    <td className="px-4 py-2.5 text-xs text-gray-400">{new Date(t.startTime).toLocaleTimeString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
