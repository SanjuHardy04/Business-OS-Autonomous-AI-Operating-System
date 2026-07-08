import * as React from 'react';
import { useState, useEffect, useCallback } from 'react';
import { Activity, AlertTriangle, BarChart3, Search, Eye, X, CheckCircle, Clock, DollarSign, Server, Shield, Zap, ExternalLink, Loader2, Terminal } from 'lucide-react';
import { api } from '../api/client';

type Tab = 'overview' | 'logs' | 'metrics' | 'alerts' | 'costs' | 'traces';

interface SystemHealth {
  status: string;
  uptime: string;
  subsystems: Record<string, { status: string; latencyMs: number; reason?: string }>;
  totalLatencyMs: number;
  lastFullCheck: string;
  logs: { totalEntries: number; fileSizeBytes: number };
  alerts: { total: number; active: number; critical: number; warning: number; info: number };
  metrics: { totalRequests: number; totalErrors: number; overallErrorRate: number; subsystems: number };
}

export function ObservabilityDashboard() {
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState('');
  const [logLevel, setLogLevel] = useState('');
  const [logs, setLogs] = useState<any[]>([]);
  const [costs, setCosts] = useState<any[]>([]);
  const [alertList, setAlertList] = useState<any[]>([]);
  const [alertStats, setAlertStats] = useState<any>(null);
  const [traceInput, setTraceInput] = useState('');
  const [traceResult, setTraceResult] = useState<any>(null);
  const [metrics, setMetrics] = useState<any>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const fetchHealth = useCallback(async () => {
    try {
      const h = await api.observability.health();
      setHealth(h as any);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchLogs = useCallback(async () => {
    try {
      const result = await api.observability.logs({
        level: logLevel || undefined,
        limit: 100,
      });
      setLogs(result.logs);
    } catch {}
  }, [logLevel]);

  const fetchCosts = useCallback(async () => {
    try {
      const result = await api.observability.costs(undefined, 100);
      setCosts(result.costs);
    } catch {}
  }, []);

  const fetchAlerts = useCallback(async () => {
    try {
      const result = await api.observability.alerts({ all: true });
      setAlertList(result.alerts);
      setAlertStats(result.stats);
    } catch {}
  }, []);

  const fetchMetrics = useCallback(async () => {
    try {
      const result = await api.observability.metrics();
      setMetrics(result);
    } catch {}
  }, []);

  useEffect(() => {
    fetchHealth();
    fetchAlerts();
  }, [fetchHealth, fetchAlerts]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      fetchHealth();
      if (activeTab === 'alerts') fetchAlerts();
      if (activeTab === 'metrics') fetchMetrics();
    }, 10000);
    return () => clearInterval(interval);
  }, [autoRefresh, activeTab, fetchHealth, fetchAlerts, fetchMetrics]);

  const toggleAutoRefresh = () => setAutoRefresh(!autoRefresh);

  const statusColor = (s: string) => {
    switch (s) {
      case 'healthy': return 'text-emerald-600 dark:text-emerald-400';
      case 'degraded': return 'text-amber-600 dark:text-amber-400';
      case 'down': return 'text-red-600 dark:text-red-400';
      default: return 'text-gray-400';
    }
  };

  const statusBg = (s: string) => {
    switch (s) {
      case 'healthy': return 'bg-emerald-100 dark:bg-emerald-900/30';
      case 'degraded': return 'bg-amber-100 dark:bg-amber-900/30';
      case 'down': return 'bg-red-100 dark:bg-red-900/30';
      default: return 'bg-gray-100 dark:bg-gray-800';
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="size-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  const tabs: { id: Tab; label: string; icon: any }[] = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'logs', label: 'Logs', icon: Terminal },
    { id: 'metrics', label: 'Metrics', icon: BarChart3 },
    { id: 'alerts', label: 'Alerts', icon: AlertTriangle },
    { id: 'costs', label: 'Costs', icon: DollarSign },
    { id: 'traces', label: 'Traces', icon: Search },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Activity className="size-6 text-emerald-600" />
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Observability & Logging</h1>
        </div>
        <div className="flex items-center gap-3">
          {health && (
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium ${statusBg(health.status)} ${statusColor(health.status)}`}>
              <span className={`size-2 rounded-full ${health.status === 'healthy' ? 'bg-emerald-500' : health.status === 'degraded' ? 'bg-amber-500' : 'bg-red-500'}`} />
              {health.status.toUpperCase()}
            </div>
          )}
          <button onClick={toggleAutoRefresh} className={`p-2 rounded-lg text-xs ${autoRefresh ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' : 'bg-gray-100 dark:bg-gray-800 text-gray-500'}`}>
            <Clock className="size-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg flex items-center gap-2 text-sm text-red-700 dark:text-red-300">
          <AlertTriangle className="size-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-gray-100 dark:bg-gray-800 p-1 rounded-lg w-fit">
        {tabs.map(t => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => { setActiveTab(t.id); if (t.id === 'logs') fetchLogs(); if (t.id === 'costs') fetchCosts(); if (t.id === 'metrics') fetchMetrics(); }}
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${activeTab === t.id ? 'bg-white dark:bg-gray-700 text-emerald-700 dark:text-emerald-300 shadow-sm' : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200'}`}
            >
              <Icon className="size-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && health && (
        <div className="space-y-6">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
              <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mb-2">
                <Server className="size-4" />
                Subsystems
              </div>
              <div className="text-2xl font-bold text-gray-900 dark:text-gray-100">{Object.keys(health.subsystems).length}</div>
              <div className="text-xs text-gray-400 mt-1">
                {Object.values(health.subsystems).filter(s => s.status === 'healthy').length} healthy
                {' / '}
                {Object.values(health.subsystems).filter(s => s.status === 'degraded').length} degraded
                {' / '}
                {Object.values(health.subsystems).filter(s => s.status === 'down').length} down
              </div>
            </div>
            <div className="p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
              <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mb-2">
                <Terminal className="size-4" />
                Log Entries
              </div>
              <div className="text-2xl font-bold text-gray-900 dark:text-gray-100">{health.logs.totalEntries.toLocaleString()}</div>
              <div className="text-xs text-gray-400 mt-1">{formatBytes(health.logs.fileSizeBytes)}</div>
            </div>
            <div className="p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
              <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mb-2">
                <AlertTriangle className="size-4" />
                Active Alerts
              </div>
              <div className="text-2xl font-bold text-gray-900 dark:text-gray-100">{health.alerts.active}</div>
              <div className="text-xs text-gray-400 mt-1">
                {health.alerts.critical > 0 && <span className="text-red-500">{health.alerts.critical} critical</span>}
                {health.alerts.warning > 0 && <span className="text-amber-500 ml-2">{health.alerts.warning} warning</span>}
                {health.alerts.info > 0 && <span className="text-gray-400 ml-2">{health.alerts.info} info</span>}
              </div>
            </div>
            <div className="p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
              <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mb-2">
                <Zap className="size-4" />
                Uptime
              </div>
              <div className="text-2xl font-bold text-gray-900 dark:text-gray-100">{health.uptime}</div>
              <div className="text-xs text-gray-400 mt-1">{health.metrics.totalRequests} req/min</div>
            </div>
          </div>

          {/* Subsystem Health Table */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Subsystem Health</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 dark:bg-gray-900/50">
                  <tr>
                    <th className="text-left px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Subsystem</th>
                    <th className="text-left px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Status</th>
                    <th className="text-right px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Latency</th>
                    <th className="text-left px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700/50">
                  {Object.entries(health.subsystems).map(([name, sh]) => (
                    <tr key={name} className="hover:bg-gray-50 dark:hover:bg-gray-700/30">
                      <td className="px-4 py-2 font-medium text-gray-900 dark:text-gray-100 capitalize">{name}</td>
                      <td className="px-4 py-2">
                        <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium ${statusBg(sh.status)} ${statusColor(sh.status)}`}>
                          <span className={`size-1.5 rounded-full ${sh.status === 'healthy' ? 'bg-emerald-500' : sh.status === 'degraded' ? 'bg-amber-500' : 'bg-red-500'}`} />
                          {sh.status}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right text-gray-600 dark:text-gray-400">{sh.latencyMs}ms</td>
                      <td className="px-4 py-2 text-gray-500 dark:text-gray-400 text-xs">{sh.reason || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Logs Tab */}
      {activeTab === 'logs' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <select value={logLevel} onChange={e => setLogLevel(e.target.value)} className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100">
              <option value="">All Levels</option>
              <option value="debug">Debug</option>
              <option value="info">Info</option>
              <option value="warn">Warning</option>
              <option value="error">Error</option>
            </select>
            <button onClick={fetchLogs} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm">Refresh</button>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            <div className="max-h-[600px] overflow-y-auto">
              {logs.length === 0 ? (
                <div className="p-8 text-center text-gray-400">
                  <Terminal className="size-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No log entries</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100 dark:divide-gray-700/50">
                  {logs.map((log, i) => (
                    <div key={i} className="px-4 py-2 hover:bg-gray-50 dark:hover:bg-gray-700/30">
                      <div className="flex items-center gap-2 text-xs text-gray-400 mb-0.5">
                        <span>{new Date(log.t).toLocaleTimeString()}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium uppercase ${
                          log.l === 'error' ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300' :
                          log.l === 'warn' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' :
                          log.l === 'debug' ? 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300' :
                          'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                        }`}>{log.l}</span>
                        <span className="font-medium text-gray-700 dark:text-gray-300">{log.m}</span>
                        {log.traceId && <span className="text-[10px] text-gray-400 font-mono">{log.traceId}</span>}
                      </div>
                      <p className="text-sm text-gray-900 dark:text-gray-100">{log.msg}</p>
                      {Object.keys(log.d || {}).length > 0 && (
                        <pre className="mt-1 text-[10px] text-gray-500 dark:text-gray-400 font-mono overflow-x-auto">{JSON.stringify(log.d, null, 1)}</pre>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Metrics Tab */}
      {activeTab === 'metrics' && (
        <div className="space-y-4">
          <button onClick={fetchMetrics} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm">Refresh Metrics</button>
          {metrics && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.entries(metrics.metrics).map(([name, m]: [string, any]) => (
                <div key={name} className="p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
                  <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 capitalize mb-3">{name}</h3>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-gray-500 dark:text-gray-400">Requests/min</span>
                      <span className="font-medium text-gray-900 dark:text-gray-100">{m.requestsLastMinute}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500 dark:text-gray-400">Errors/min</span>
                      <span className={`font-medium ${m.errorsLastMinute > 0 ? 'text-red-600' : 'text-gray-900 dark:text-gray-100'}`}>{m.errorsLastMinute}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500 dark:text-gray-400">P50 Latency</span>
                      <span className="font-medium text-gray-900 dark:text-gray-100">{m.p50Latency.toFixed(0)}ms</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500 dark:text-gray-400">P95 Latency</span>
                      <span className={`font-medium ${m.p95Latency > 1000 ? 'text-amber-600' : 'text-gray-900 dark:text-gray-100'}`}>{m.p95Latency.toFixed(0)}ms</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500 dark:text-gray-400">P99 Latency</span>
                      <span className={`font-medium ${m.p99Latency > 3000 ? 'text-red-600' : 'text-gray-900 dark:text-gray-100'}`}>{m.p99Latency.toFixed(0)}ms</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-500 dark:text-gray-400">Error Rate</span>
                      <span className={`font-medium ${m.errorRate > 0.05 ? 'text-red-600' : 'text-gray-900 dark:text-gray-100'}`}>{(m.errorRate * 100).toFixed(1)}%</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {metrics && Object.keys(metrics.metrics).length === 0 && (
            <div className="p-8 text-center text-gray-400">
              <BarChart3 className="size-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">No metrics recorded yet. Make API calls to populate.</p>
            </div>
          )}
        </div>
      )}

      {/* Alerts Tab */}
      {activeTab === 'alerts' && (
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            {alertStats && (
              <div className="flex gap-3 text-sm">
                <span className="text-gray-500">Active: <strong className="text-gray-900 dark:text-gray-100">{alertStats.active}</strong></span>
                <span className="text-red-500">Critical: <strong>{alertStats.critical}</strong></span>
                <span className="text-amber-500">Warning: <strong>{alertStats.warning}</strong></span>
                <span className="text-gray-400">Info: <strong>{alertStats.info}</strong></span>
              </div>
            )}
            <button onClick={fetchAlerts} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm ml-auto">Refresh</button>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            {alertList.length === 0 ? (
              <div className="p-8 text-center text-gray-400">
                <CheckCircle className="size-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No alerts</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-gray-700/50">
                {alertList.slice(0, 100).map((alert: any) => (
                  <div key={alert.id} className={`px-4 py-3 ${!alert.acknowledged ? (alert.severity === 'critical' ? 'bg-red-50 dark:bg-red-900/10' : alert.severity === 'warning' ? 'bg-amber-50 dark:bg-amber-900/10' : '') : ''}`}>
                    <div className="flex items-start justify-between">
                      <div className="flex items-start gap-3">
                        <div className={`mt-0.5 size-2 rounded-full shrink-0 ${
                          alert.severity === 'critical' ? 'bg-red-500' : alert.severity === 'warning' ? 'bg-amber-500' : 'bg-gray-400'
                        }`} />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className={`text-xs font-medium uppercase ${
                              alert.severity === 'critical' ? 'text-red-600' : alert.severity === 'warning' ? 'text-amber-600' : 'text-gray-500'
                            }`}>{alert.severity}</span>
                            <span className="text-xs text-gray-400">{new Date(alert.timestamp).toLocaleString()}</span>
                            {alert.traceId && <span className="text-[10px] font-mono text-gray-400">{alert.traceId}</span>}
                          </div>
                          <p className="text-sm text-gray-900 dark:text-gray-100 mt-0.5">{alert.message}</p>
                          <span className="text-[10px] text-gray-400 font-mono">{alert.id}</span>
                        </div>
                      </div>
                      {!alert.acknowledged && (
                        <button
                          onClick={async () => {
                            await api.observability.acknowledgeAlert(alert.id);
                            fetchAlerts();
                          }}
                          className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded text-gray-400 hover:text-gray-700 dark:hover:text-gray-300"
                        >
                          <CheckCircle className="size-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Costs Tab */}
      {activeTab === 'costs' && (
        <div className="space-y-4">
          <button onClick={fetchCosts} className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm">Refresh</button>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            {costs.length === 0 ? (
              <div className="p-8 text-center text-gray-400">
                <DollarSign className="size-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No cost entries</p>
              </div>
            ) : (
              <div className="max-h-[600px] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 dark:bg-gray-900/50">
                    <tr>
                      <th className="text-left px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Time</th>
                      <th className="text-left px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Agent</th>
                      <th className="text-left px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Model</th>
                      <th className="text-right px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Tokens</th>
                      <th className="text-right px-4 py-2 font-medium text-gray-500 dark:text-gray-400">Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700/50">
                    {costs.map((c: any, i: number) => (
                      <tr key={i} className="hover:bg-gray-50 dark:hover:bg-gray-700/30">
                        <td className="px-4 py-2 text-gray-500 dark:text-gray-400 text-xs">{new Date(c.t).toLocaleTimeString()}</td>
                        <td className="px-4 py-2 font-medium text-gray-900 dark:text-gray-100">{c.d?.agentId || '-'}</td>
                        <td className="px-4 py-2 text-gray-700 dark:text-gray-300">{c.d?.model || '-'}</td>
                        <td className="px-4 py-2 text-right text-gray-600 dark:text-gray-400">{(c.d?.tokensIn || 0) + (c.d?.tokensOut || 0)}</td>
                        <td className="px-4 py-2 text-right font-mono text-gray-900 dark:text-gray-100">${(c.d?.cost || 0).toFixed(6)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Traces Tab */}
      {activeTab === 'traces' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <input
              type="text"
              value={traceInput}
              onChange={e => setTraceInput(e.target.value)}
              placeholder="Enter trace ID (e.g., trace_abc123...)"
              className="flex-1 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100"
            />
            <button
              onClick={async () => {
                if (!traceInput.trim()) return;
                try {
                  const result = await api.observability.trace(traceInput.trim());
                  setTraceResult(result);
                } catch (e: any) {
                  setTraceResult({ error: e.message });
                }
              }}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm"
            >
              <Search className="size-4" />
            </button>
          </div>
          {traceResult && (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4">
              {traceResult.error ? (
                <p className="text-sm text-red-600">{traceResult.error}</p>
              ) : (
                <div className="space-y-4">
                  <div className="flex gap-4 text-sm">
                    <span className="text-gray-500">Trace: <strong className="text-gray-900 dark:text-gray-100 font-mono">{traceResult.traceId}</strong></span>
                    <span className="text-gray-500">Total entries: <strong className="text-gray-900 dark:text-gray-100">{traceResult.totalEntries}</strong></span>
                    <span className="text-gray-500">Logs: <strong className="text-gray-900 dark:text-gray-100">{traceResult.logs}</strong></span>
                    <span className="text-gray-500">Costs: <strong className="text-gray-900 dark:text-gray-100">{traceResult.costs}</strong></span>
                    <span className="text-gray-500">Alerts: <strong className="text-gray-900 dark:text-gray-100">{traceResult.alerts}</strong></span>
                  </div>

                  {traceResult.entries?.logs?.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Logs</h4>
                      {traceResult.entries.logs.map((log: any, i: number) => (
                        <div key={i} className="text-xs text-gray-700 dark:text-gray-300 font-mono py-1 border-b border-gray-100 dark:border-gray-700/50">
                          <span className="text-gray-400">[{new Date(log.t).toLocaleTimeString()}]</span>{' '}
                          <span className={`uppercase ${log.l === 'error' ? 'text-red-500' : log.l === 'warn' ? 'text-amber-500' : 'text-gray-500'}`}>{log.l}</span>{' '}
                          {log.msg}
                        </div>
                      ))}
                    </div>
                  )}

                  {traceResult.entries?.costs?.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Costs</h4>
                      {traceResult.entries.costs.map((c: any, i: number) => (
                        <div key={i} className="text-xs text-gray-700 dark:text-gray-300 font-mono py-1 border-b border-gray-100 dark:border-gray-700/50">
                          ${(c.d?.cost || 0).toFixed(6)} — {c.d?.model} — {(c.d?.tokensIn || 0) + (c.d?.tokensOut || 0)} tokens
                        </div>
                      ))}
                    </div>
                  )}

                  {traceResult.entries?.alerts?.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Alerts</h4>
                      {traceResult.entries.alerts.map((a: any, i: number) => (
                        <div key={i} className="text-xs py-1 border-b border-gray-100 dark:border-gray-700/50">
                          <span className={`${a.severity === 'critical' ? 'text-red-500' : a.severity === 'warning' ? 'text-amber-500' : 'text-gray-500'}`}>{a.severity}</span>{' '}
                          {a.message}
                        </div>
                      ))}
                    </div>
                  )}

                  {traceResult.totalEntries === 0 && (
                    <p className="text-sm text-gray-400">No entries found for this trace ID.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
