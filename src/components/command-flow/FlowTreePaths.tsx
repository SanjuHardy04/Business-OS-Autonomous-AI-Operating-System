import * as React from 'react';

interface NodePos {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  status: string;
}

interface FlowTreePathsProps {
  orchestratorPos: NodePos | null;
  headPositions: NodePos[];
  workerPositions: NodePos[];
  workersByHead: Record<string, string[]>;
}

function isConnected(status: string): boolean {
  return status === 'active' || status === 'degraded';
}

function pathStatus(status: string): { opacity: number; dash: string; width: number; glow: boolean } {
  if (status === 'active') return { opacity: 1, dash: '8 3', width: 3, glow: true };
  if (status === 'degraded') return { opacity: 0.8, dash: '6 4', width: 2.5, glow: false };
  if (status === 'error') return { opacity: 0.6, dash: '4 4 10 4', width: 2, glow: false };
  return { opacity: 0.35, dash: '4 6', width: 1.5, glow: false };
}

function statusColor(status: string, accentVar: string): string {
  if (status === 'active') return `var(${accentVar})`;
  if (status === 'degraded') return 'var(--color-warning)';
  if (status === 'error') return 'var(--color-danger)';
  return 'var(--color-muted)';
}

export function FlowTreePaths({ orchestratorPos, headPositions, workerPositions, workersByHead }: FlowTreePathsProps) {
  const paths: { d: string; id: string; status: string; accentVar: string; label: string }[] = [];

  const deptAccents: Record<string, string> = {
    'exec-ops': '--color-accent',
    'sec-risk': '--color-danger',
    engineering: '--color-warning',
    marketing: '--color-secondary',
    sales: '--color-success',
  };

  if (orchestratorPos) {
    const ox = orchestratorPos.x + orchestratorPos.w / 2;
    const oy = orchestratorPos.y + orchestratorPos.h;

    for (const hp of headPositions) {
      const hx = hp.x + hp.w / 2;
      const hy = hp.y;
      const accentVar = deptAccents[hp.id] || '--color-accent';
      const lbl = hp.id === 'exec-ops' ? 'Commands Reports' : '';

      paths.push({
        d: `M ${ox} ${oy} L ${hx} ${hy}`,
        id: `O-${hp.id}`,
        status: isConnected(hp.status) ? orchestratorPos.status : 'offline',
        accentVar,
        label: lbl,
      });
    }
  }

  for (const hp of headPositions) {
    const hx = hp.x + hp.w / 2;
    const hy = hp.y + hp.h;
    const workerIds = workersByHead[hp.id] || [];
    const accentVar = deptAccents[hp.id] || '--color-accent';

    for (const wid of workerIds) {
      const wp = workerPositions.find(p => p.id === wid);
      if (!wp) continue;
      const wx = wp.x + wp.w / 2;
      const wy = wp.y;

      paths.push({
        d: `M ${hx} ${hy} L ${wx} ${wy}`,
        id: `${hp.id}-${wid}`,
        status: isConnected(wp.status) && isConnected(hp.status) ? hp.status : 'offline',
        accentVar,
        label: '',
      });
    }
  }

  if (paths.length === 0) return null;

  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none z-10" style={{ minHeight: 600 }}>
      <defs>
        {paths.map((p, i) => (
          <filter key={`path-glow-${i}`} id={`path-glow-${i}`}>
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        ))}
      </defs>
      {paths.map((p, i) => {
        const st = pathStatus(p.status);
        const color = statusColor(p.status, p.accentVar);
        return (
          <g key={p.id}>
            {/* Background stroke for contrast */}
            <path
              d={p.d}
              fill="none"
              stroke="var(--color-surface)"
              strokeWidth={st.width + 2}
              strokeOpacity={0.9}
            />
            {/* Foreground colored stroke */}
            <path
              d={p.d}
              fill="none"
              stroke={color}
              strokeWidth={st.width}
              strokeOpacity={st.opacity}
              strokeDasharray={st.dash}
              filter={st.glow ? `url(#path-glow-${i})` : undefined}
              className="transition-all duration-500"
            >
              {isConnected(p.status) && (
                <animate attributeName="stroke-dashoffset" from="0" to="-22" dur="1.2s" repeatCount="indefinite" />
              )}
            </path>
          </g>
        );
      })}
    </svg>
  );
}
