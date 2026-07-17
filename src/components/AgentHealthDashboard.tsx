import * as React from 'react';
import { Activity, AlertTriangle, CheckCircle, Clock, Cpu, Loader2, Radio, RefreshCw, Server, XCircle, Zap, Wifi, WifiOff } from 'lucide-react';
import { useAgentHealthSSE } from '../hooks/useAgentHealthSSE';
import type { HealthSSESnapshot } from '../hooks/useAgentHealthSSE';

function connectionColor(state: string): string {
  switch (state) {
    case 'connected': return 'text-emerald-600 dark:text-emerald-400';
    case 'connecting': return 'text-amber-500';
    default: return 'text-red-500';
  }
}

function statusColor(status: string): string {
  switch (status) {
    case 'healthy': return 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-500/30';
    case 'degraded': return 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-500/20';
    case 'critical': return 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-500/30';
    default: return 'text-gray-500 bg-gray-50 dark:bg-gray-900/20 border-gray-200 dark:border-gray-600/30';
  }
}

function statusBg(status: string): string {
  switch (status) {
    case 'healthy': return 'bg-emerald-500';
    case 'degraded': return 'bg-amber-500';
    case 'critical': return 'bg-red-500';
    default: return 'bg-gray-400';
  }
}

function TrendIndicator({ trend }: { trend?: string }) {
  if (!trend || trend === 'stable') return null;
  const up = trend === 'up';
  return (
    <span className={`text-xs flex items-center gap-0.5 ${up ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
      {up ? '↑' : '↓'} {up ? 'improving' : 'declining'}
    </span>
  );
}

function formatMs(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)}s`;
  return `${ms.toFixed(0)}ms`;
}

function scoreColor(score: number): string {
  if (score >= 80) return 'text-emerald-600 dark:text-emerald-400';
  if (score >= 50) return 'text-amber-600 dark:text-amber-400';
  return 'text-red-600 dark:text-red-400';
}

function SummaryBar({ snapshot, count }: { snapshot: HealthSSESnapshot; count: number }) {
  const s = snapshot.stats;
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
      <div className="bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl p-3.5">
        <div className="text-[10px] font-semibold text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">Total Agents</div>
        <div className="text-xl font-bold text-[#1c1917] dark:text-[#f0ece6] mt-1">{count}</div>
      </div>
      <div className="bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl p-3.5">
        <div className="text-[10px] font-semibold text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">Healthy</div>
        <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{s.healthy}</div>
      </div>
      <div className="bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl p-3.5">
        <div className="text-[10px] font-semibold text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">Degraded</div>
        <div className="text-xl font-bold text-amber-600 dark:text-amber-400 mt-1">{s.degraded}</div>
      </div>
      <div className="bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl p-3.5">
        <div className="text-[10px] font-semibold text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">Critical</div>
        <div className="text-xl font-bold text-red-600 dark:text-red-400 mt-1">{s.critical}</div>
      </div>
      <div className="bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl p-3.5">
        <div className="text-[10px] font-semibold text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">Avg Score</div>
        <div className={`text-xl font-bold ${scoreColor(s.avgScore)} mt-1`}>{s.avgScore.toFixed(0)}</div>
      </div>
      <div className="bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl p-3.5">
        <div className="text-[10px] font-semibold text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">Total Runs</div>
        <div className="text-xl font-bold text-[#1c1917] dark:text-[#f0ece6] mt-1">{s.totalRuns.toLocaleString()}</div>
      </div>
    </div>
  );
}

function AgentCard({ score }: { score: NonNullable<HealthSSESnapshot['scores'][number]> }) {
  const status = score.status;
  return (
    <div className={`bg-white dark:bg-[#1c1917] border ${statusColor(status).split(' ').slice(-2).join(' ')} rounded-xl p-4 transition-all hover:shadow-sm`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <Cpu className="size-4 shrink-0 text-[#8a8075] dark:text-[#87807a]" />
          <span className="font-semibold text-sm text-[#1c1917] dark:text-[#f0ece6] truncate">{score.agentId}</span>
        </div>
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${statusColor(status)}`}>
          {status}
        </span>
      </div>
      <div className="space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-[#8a8075] dark:text-[#87807a]">Score</span>
          <span className={`font-bold ${scoreColor(score.score)}`}>{score.score.toFixed(0)}/100</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#8a8075] dark:text-[#87807a]">Success Rate</span>
          <span className="font-medium text-[#1c1917] dark:text-[#f0ece6]">{(score.successRate * 100).toFixed(1)}%</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#8a8075] dark:text-[#87807a]">Avg Latency</span>
          <span className="font-medium text-[#1c1917] dark:text-[#f0ece6]">{formatMs(score.avgLatencyMs)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#8a8075] dark:text-[#87807a]">Avg Cost</span>
          <span className="font-medium text-[#1c1917] dark:text-[#f0ece6]">${score.avgCost.toFixed(4)}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#8a8075] dark:text-[#87807a]">Total Runs</span>
          <span className="font-medium text-[#1c1917] dark:text-[#f0ece6]">{score.totalRuns}</span>
        </div>
      </div>
      {score.breakdown && (
        <div className="mt-3 pt-3 border-t border-[#e8e4de] dark:border-[#2a2724] space-y-1.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[#8a8075] dark:text-[#87807a]">Latency</span>
            <div className="flex items-center gap-1.5">
              <div className="w-16 h-1.5 bg-[#e8e4de] dark:bg-[#2a2724] rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${score.breakdown.latencyScore >= 80 ? 'bg-emerald-500' : score.breakdown.latencyScore >= 50 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${score.breakdown.latencyScore}%` }} />
              </div>
              <span className={`font-medium ${scoreColor(score.breakdown.latencyScore)}`}>{score.breakdown.latencyScore.toFixed(0)}</span>
            </div>
          </div>
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[#8a8075] dark:text-[#87807a]">Success</span>
            <div className="flex items-center gap-1.5">
              <div className="w-16 h-1.5 bg-[#e8e4de] dark:bg-[#2a2724] rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${score.breakdown.successScore >= 80 ? 'bg-emerald-500' : score.breakdown.successScore >= 50 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${score.breakdown.successScore}%` }} />
              </div>
              <span className={`font-medium ${scoreColor(score.breakdown.successScore)}`}>{score.breakdown.successScore.toFixed(0)}</span>
            </div>
          </div>
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[#8a8075] dark:text-[#87807a]">Cost</span>
            <div className="flex items-center gap-1.5">
              <div className="w-16 h-1.5 bg-[#e8e4de] dark:bg-[#2a2724] rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${score.breakdown.costScore >= 80 ? 'bg-emerald-500' : score.breakdown.costScore >= 50 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${score.breakdown.costScore}%` }} />
              </div>
              <span className={`font-medium ${scoreColor(score.breakdown.costScore)}`}>{score.breakdown.costScore.toFixed(0)}</span>
            </div>
          </div>
        </div>
      )}
      {score.replacementAgentId && (
        <div className="mt-2 text-[10px] text-amber-600 dark:text-amber-400 flex items-center gap-1 bg-amber-50 dark:bg-amber-950/10 px-2 py-1 rounded-lg">
          <RefreshCw className="size-3" />
          Replaced by {score.replacementAgentId}
        </div>
      )}
    </div>
  );
}

function QueuePanel({ snapshot }: { snapshot: HealthSSESnapshot }) {
  const q = snapshot.queueStats;
  const hasTasks = q.totalTasks > 0;
  return (
    <div className="bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl p-4">
      <div className="flex items-center gap-2 mb-3">
        <Clock className="size-4 text-[#8a8075] dark:text-[#87807a]" />
        <span className="font-semibold text-sm text-[#1c1917] dark:text-[#f0ece6]">Queue Depth</span>
      </div>
      {!hasTasks ? (
        <div className="text-center py-8 text-[#8a8075] dark:text-[#87807a] text-xs">
          <CheckCircle className="size-8 mx-auto mb-2 text-emerald-500" />
          No queued tasks
        </div>
      ) : (
        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between py-1">
            <span className="text-[#8a8075] dark:text-[#87807a]">Queued</span>
            <span className="font-semibold text-[#1c1917] dark:text-[#f0ece6]">{q.totalQueued}</span>
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-[#8a8075] dark:text-[#87807a]">Running</span>
            <span className="font-semibold text-[#1c1917] dark:text-[#f0ece6]">{q.totalRunning}</span>
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-[#8a8075] dark:text-[#87807a]">Completed</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">{q.totalCompleted}</span>
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-[#8a8075] dark:text-[#87807a]">Failed</span>
            <span className="font-semibold text-red-600 dark:text-red-400">{q.totalFailed}</span>
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-[#8a8075] dark:text-[#87807a]">Cancelled</span>
            <span className="font-semibold text-[#8a8075] dark:text-[#87807a]">{q.totalCancelled}</span>
          </div>
          <div className="flex items-center justify-between py-1 border-t border-[#e8e4de] dark:border-[#2a2724] mt-1 pt-2">
            <span className="font-semibold text-[#1c1917] dark:text-[#f0ece6]">Total</span>
            <span className="font-bold text-[#1c1917] dark:text-[#f0ece6]">{q.totalTasks}</span>
          </div>
          {q.agents > 0 && (
            <div className="mt-3 pt-2 border-t border-[#e8e4de] dark:border-[#2a2724]">
              <div className="text-[10px] font-semibold text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider mb-1.5">Per Agent</div>
              {Object.entries(q.perAgent).slice(0, 5).map(([agentId, counts]) => (
                <div key={agentId} className="flex items-center justify-between py-0.5 text-[10px]">
                  <span className="text-[#57534e] dark:text-[#a8a09a] truncate max-w-[120px]">{agentId}</span>
                  <span className={`${counts.queued > 0 ? 'text-amber-500' : 'text-emerald-500'} font-medium`}>
                    {counts.queued}Q / {counts.running}R
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AlertsFeed({ snapshot }: { snapshot: HealthSSESnapshot }) {
  const alerts = snapshot.alerts;
  return (
    <div className="bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl p-4">
      <div className="flex items-center gap-2 mb-3">
        <AlertTriangle className="size-4 text-[#8a8075] dark:text-[#87807a]" />
        <span className="font-semibold text-sm text-[#1c1917] dark:text-[#f0ece6]">Recent Alerts</span>
        {alerts.length > 0 && (
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 ml-auto">
            {alerts.length}
          </span>
        )}
      </div>
      {alerts.length === 0 ? (
        <div className="text-center py-8 text-[#8a8075] dark:text-[#87807a] text-xs">
          <CheckCircle className="size-8 mx-auto mb-2 text-emerald-500" />
          No recent alerts
        </div>
      ) : (
        <div className="space-y-2 max-h-[320px] overflow-y-auto">
          {alerts.map((alert) => (
            <div key={alert.id} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-red-50/50 dark:bg-red-950/10 border border-red-100 dark:border-red-500/10 text-xs">
              <AlertTriangle className="size-3.5 mt-0.5 shrink-0 text-red-500" />
              <div className="min-w-0">
                <div className="font-medium text-[#1c1917] dark:text-[#f0ece6]">{alert.agentId}</div>
                <div className="text-[#57534e] dark:text-[#a8a09a] mt-0.5">{alert.reason}</div>
                <div className="flex items-center gap-2 mt-1 text-[10px] text-[#8a8075] dark:text-[#87807a]">
                  <span>Score: {alert.score.toFixed(0)}</span>
                  <span>·</span>
                  <span>{new Date(alert.timestamp).toLocaleString()}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AgentHealthDashboard() {
  const { snapshot, connectionState, error } = useAgentHealthSSE();

  if (connectionState === 'connecting' && !snapshot) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <Loader2 className="size-8 animate-spin text-[#2b6f4c] dark:text-[#4ade80] mx-auto mb-3" />
          <p className="text-sm font-medium text-[#57534e] dark:text-[#a8a09a]">Connecting to health stream...</p>
        </div>
      </div>
    );
  }

  if (connectionState === 'error' && !snapshot) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center max-w-md">
          <WifiOff className="size-10 text-red-500 mx-auto mb-3" />
          <p className="text-sm font-semibold text-red-600 dark:text-red-400 mb-1">Connection Failed</p>
          <p className="text-xs text-[#57534e] dark:text-[#a8a09a]">{error || 'Could not connect to health stream'}</p>
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <Server className="size-10 text-[#8a8075] dark:text-[#87807a] mx-auto mb-3" />
          <p className="text-sm font-medium text-[#57534e] dark:text-[#a8a09a]">Waiting for health data...</p>
        </div>
      </div>
    );
  }

  const { scores, queueStats, alerts } = snapshot;
  const isDisconnected = connectionState === 'disconnected';

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-7xl mx-auto">
      {isDisconnected && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/10 border border-amber-200 dark:border-amber-500/20 text-xs text-amber-700 dark:text-amber-400 animate-pulse">
          <WifiOff className="size-3.5" />
          Connection lost — auto-reconnecting...
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-950/10 border border-red-200 dark:border-red-500/20 text-xs text-red-600 dark:text-red-400">
          <AlertTriangle className="size-3.5" />
          {error}
        </div>
      )}

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-[#1c1917] dark:text-[#f0ece6]">Agent Health Dashboard</h1>
          <p className="text-xs text-[#8a8075] dark:text-[#87807a] mt-0.5">Real-time health status of all agents</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <div className={`size-2 rounded-full ${connectionState === 'connected' ? 'bg-emerald-500 animate-pulse' : connectionState === 'connecting' ? 'bg-amber-500 animate-pulse' : 'bg-red-500'}`} />
          <span className={`font-medium ${connectionColor(connectionState)}`}>
            {connectionState === 'connected' ? 'Live' : connectionState === 'connecting' ? 'Connecting...' : 'Disconnected'}
          </span>
          <span className="text-[#8a8075] dark:text-[#87807a]">
            {new Date(snapshot.timestamp).toLocaleTimeString()}
          </span>
        </div>
      </div>

      <SummaryBar snapshot={snapshot} count={scores.length} />

      {scores.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl">
          <Cpu className="size-10 text-[#8a8075] dark:text-[#87807a] mx-auto mb-3" />
          <p className="text-sm font-medium text-[#57534e] dark:text-[#a8a09a]">No agents tracked yet</p>
          <p className="text-xs text-[#8a8075] dark:text-[#87807a] mt-1">Agents will appear here once they start running</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {scores.map((score) => (
            <AgentCard key={score.agentId} score={score} />
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <QueuePanel snapshot={snapshot} />
        <AlertsFeed snapshot={snapshot} />
      </div>
    </div>
  );
}
