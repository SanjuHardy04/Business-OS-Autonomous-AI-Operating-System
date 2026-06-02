import * as React from 'react';
import { Activity, Wifi, WifiOff, RefreshCw, GitBranch, LayoutGrid } from 'lucide-react';
import type { Department, LiveLog } from '../types';
import { api } from '../api/client';
import { FlowParticleBackground } from './command-flow/FlowParticleBackground';
import { FlowVerticalTree } from './command-flow/FlowVerticalTree';
import { FlowLegend } from './command-flow/FlowLegend';
import { WorkflowCanvas } from './workflow-canvas/WorkflowCanvas';
import { useCanvasStore } from './workflow-canvas/useCanvasStore';

interface CommandFlowProps {
  departments: Department[];
  onOpenDetail: (dept: Department) => void;
}

function statusOnline(status: string): boolean {
  return status === 'active' || status === 'degraded';
}

export function CommandFlow({ departments, onOpenDetail }: CommandFlowProps) {
  const [liveLogs, setLiveLogs] = React.useState<LiveLog[]>([]);
  const [isPolling, setIsPolling] = React.useState(true);
  const [fetchError, setFetchError] = React.useState(false);
  const pollRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const viewMode = useCanvasStore(s => s.viewMode);
  const setViewMode = useCanvasStore(s => s.setViewMode);

  React.useEffect(() => {
    function fetchLogs() {
      api.logs.list()
        .then(logs => {
          setLiveLogs(logs as unknown as LiveLog[]);
          setFetchError(false);
          setIsPolling(true);
        })
        .catch(() => {
          setIsPolling(false);
          setFetchError(true);
        });
    }
    fetchLogs();
    pollRef.current = setInterval(fetchLogs, 4000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  const anyOnline = departments.some(d => statusOnline(d.status));
  const onlineCount = departments.filter(d => statusOnline(d.status)).length;

  return (
    <div className="relative space-y-0 pb-16 fade-in select-none">
      {viewMode === 'tree' && <FlowParticleBackground />}

      <div className="border-b border-[var(--color-border)] pb-3 mb-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-[var(--color-text)] tracking-tight flex items-center gap-2">
              <Activity className="size-5 text-[var(--color-accent)]" />
              AI Command Flow
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)] mt-1">
              {viewMode === 'tree'
                ? 'Real-time hierarchical visualization of agent communication and status'
                : 'Interactive workflow canvas — drag, zoom, and manage agents'}
            </p>
          </div>
          {/* View toggle */}
          <div className="flex items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('tree')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-mono transition-colors ${
                viewMode === 'tree'
                  ? 'bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              <GitBranch className="size-3.5" />
              Tree
            </button>
            <button
              type="button"
              onClick={() => setViewMode('canvas')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-mono transition-colors ${
                viewMode === 'canvas'
                  ? 'bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'
              }`}
            >
              <LayoutGrid className="size-3.5" />
              Canvas
            </button>
          </div>
        </div>
      </div>

      {/* Status Banner */}
      {fetchError ? (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--color-danger-bg)] border border-[var(--color-danger)]/20 text-[10px] font-mono text-[var(--color-danger)] mb-4">
          <WifiOff className="size-3.5 shrink-0" />
          <span>Connection failed. Retrying...</span>
          <RefreshCw className="size-3 ml-auto animate-spin" />
        </div>
      ) : !anyOnline ? (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--color-warning-bg)] border border-[var(--color-warning)]/20 text-[10px] font-mono text-[var(--color-warning)] mb-4">
          <WifiOff className="size-3.5 shrink-0" />
          <span>All agents offline. Configure API keys to activate the command flow.</span>
          <RefreshCw className="size-3 ml-auto animate-spin" />
        </div>
      ) : (
        <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--color-accent-bg)] border border-[var(--color-accent)]/20 text-[10px] font-mono text-[var(--color-accent)] mb-4">
          <Wifi className="size-3.5 shrink-0" />
          <span>{onlineCount} agents online · Command flow active</span>
          <span className="ml-auto flex items-center gap-1">
            <span className="size-1.5 rounded-full bg-[var(--color-accent)] animate-pulse" />
            {isPolling ? 'Live' : 'Connected'}
          </span>
        </div>
      )}

      {/* Empty State */}
      {departments.length === 0 && !fetchError && (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <Activity className="size-12 text-[var(--color-muted)] mb-4" />
          <h3 className="text-sm font-semibold text-[var(--color-text)] mb-1">No Agents Configured</h3>
          <p className="text-xs text-[var(--color-text-secondary)] max-w-md">
            Add API keys and configure your first agent to activate the command flow visualization.
          </p>
        </div>
      )}

      {/* Tree or Canvas View */}
      {departments.length > 0 && viewMode === 'tree' && (
        <FlowVerticalTree
          departments={departments}
          logs={liveLogs}
          onOpenDetail={onOpenDetail}
        />
      )}

      {departments.length > 0 && viewMode === 'canvas' && (
        <WorkflowCanvas
          departments={departments}
          logs={liveLogs}
          onOpenDetail={onOpenDetail}
        />
      )}

      {viewMode === 'tree' && <FlowLegend />}
    </div>
  );
}
