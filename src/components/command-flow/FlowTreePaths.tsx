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
  if (status === 'active') return { opacity: 0.7, dash: '6 3', width: 2, glow: true };
  if (status === 'degraded') return { opacity: 0.4, dash: '4 4', width: 1.5, glow: false };
  if (status === 'error') return { opacity: 0.3, dash: '2 4 8 4', width: 1.5, glow: false };
  return { opacity: 0.12, dash: '3 5', width: 1, glow: false };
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
      const midY = (oy + hy) / 2;
      const accentVar = deptAccents[hp.id] || '--color-accent';
      const lbl = hp.id === 'exec-ops' ? 'Commands Reports' : '';

      paths.push({
        d: `M ${ox} ${oy} Q ${ox + (hx - ox) * 0.5} ${midY}, ${hx} ${hy}`,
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
      const midY = (hy + wy) / 2;

      paths.push({
        d: `M ${hx} ${hy} Q ${hx + (wx - hx) * 0.3} ${midY}, ${wx} ${wy}`,
        id: `${hp.id}-${wid}`,
        status: isConnected(wp.status) && isConnected(hp.status) ? hp.status : 'offline',
        accentVar,
        label: '',
      });
    }
  }

  if (paths.length === 0) return null;

  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none z-0" style={{ minHeight: 600 }}>
      <defs>
        {paths.map((p, i) => (
          <filter key={`path-glow-${i}`} id={`path-glow-${i}`}>
            <feGaussianBlur stdDeviation="2" result="blur" />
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
                <animate attributeName="stroke-dashoffset" from="0" to="-18" dur="1.5s" repeatCount="indefinite" />
              )}
            </path>
          </g>
        );
      })}
    </svg>
  );
}
