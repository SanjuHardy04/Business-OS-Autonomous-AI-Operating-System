import * as React from 'react';
import { Activity, Bot, Shield, Zap, Cpu, PanelLeftClose, PanelLeft } from 'lucide-react';
import type { Department, LiveLog } from '../types';
import { api } from '../api/client';
import { FlowParticleBackground } from './command-flow/FlowParticleBackground';
import { FlowOrchestratorNode } from './command-flow/FlowOrchestratorNode';
import { FlowConnectionLines } from './command-flow/FlowConnectionLines';
import { FlowDepartment } from './command-flow/FlowDepartment';
import { FlowSystemBanner } from './command-flow/FlowSystemBanner';
import { FlowLegend } from './command-flow/FlowLegend';

interface CommandFlowProps {
  departments: Department[];
  onOpenDetail: (dept: Department) => void;
  onToggleSidebar?: () => void;
}

const DEPT_ICONS: Record<string, React.ReactNode> = {
  'exec-ops': <Zap className="size-4" />,
  'sec-risk': <Shield className="size-4" />,
  engineering: <Cpu className="size-4" />,
  marketing: <Activity className="size-4" />,
  sales: <Bot className="size-4" />,
};

const DEPT_ACCENTS: Record<string, string> = {
  'exec-ops': '--color-accent',
  'sec-risk': '--color-danger',
  engineering: '--color-warning',
  marketing: '--color-secondary',
  sales: '--color-success',
};

function deptLogs(deptId: string, logs: LiveLog[]): LiveLog[] {
  const key = deptId.toUpperCase().slice(0, 2);
  return logs.filter(l => l.department.toUpperCase().slice(0, 2) === key).slice(0, 3);
}

function statusOnline(status: string): boolean {
  return status === 'active' || status === 'degraded';
}

export function CommandFlow({ departments, onOpenDetail, onToggleSidebar }: CommandFlowProps) {
  const [liveLogs, setLiveLogs] = React.useState<LiveLog[]>([]);
  const [isPolling, setIsPolling] = React.useState(true);
  const pollRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

  const orchestrator = React.useMemo(
    () => departments.find(d => d.tier === 'orchestrator'),
    [departments]
  );

  const heads = React.useMemo(
    () => departments.filter(d => d.tier === 'head'),
    [departments]
  );

  const workersByHead = React.useMemo(() => {
    const map: Record<string, Department[]> = {};
    for (const head of heads) {
      map[head.id] = departments.filter(w => w.tier === 'worker' && w.departmentHeadId === head.id);
    }
    return map;
  }, [departments, heads]);

  React.useEffect(() => {
    function fetchLogs() {
      api.logs.list().then(setLiveLogs).catch(() => setIsPolling(false));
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
      <FlowParticleBackground />

      <div className="border-b border-[var(--color-border)] pb-3 mb-6 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[var(--color-text)] tracking-tight flex items-center gap-2">
            <Activity className="size-5 text-[var(--color-accent)]" />
            AI Command Flow
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)] mt-1">
            Real-time hierarchical visualization of agent communication and status
          </p>
        </div>
        {onToggleSidebar && (
          <button
            onClick={onToggleSidebar}
            className="shrink-0 p-2 rounded-lg border border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-accent-bg)] transition-all cursor-pointer"
            title="Toggle sidebar"
          >
            <PanelLeftClose className="size-4" />
          </button>
        )}
      </div>

      <FlowSystemBanner anyOnline={anyOnline} onlineCount={onlineCount} isPolling={isPolling} />

      {orchestrator && (
        <FlowOrchestratorNode orchestrator={orchestrator} onOpenDetail={onOpenDetail} />
      )}

      <FlowConnectionLines heads={heads} />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {heads.map((head, i) => {
          const deptId = head.departmentId || '';
          const workers = workersByHead[head.id] || [];
          return (
            <div key={head.id} className="contents">
              <FlowDepartment head={head}
              workers={workers}
              logs={deptLogs(deptId, liveLogs)}
              accentVar={DEPT_ACCENTS[deptId] || '--color-accent'}
              accentIcon={DEPT_ICONS[deptId] || <Cpu className="size-4" />}
              index={i}
              onOpenDetail={onOpenDetail}
            />
            </div>
          );
        })}
      </div>

      <FlowLegend />
    </div>
  );
}
