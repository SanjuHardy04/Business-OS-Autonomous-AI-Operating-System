import { memo } from 'react';
import { BaseEdge, getStraightPath, type EdgeProps } from '@xyflow/react';

export interface AgentEdgeData {
  status: 'active' | 'degraded' | 'error' | 'offline' | 'paused';
  accentColor: string;
  [key: string]: unknown;
}

function edgeStyle(status: string, accentColor: string) {
  switch (status) {
    case 'active':
      return { stroke: `var(${accentColor})`, strokeWidth: 2.5, strokeDasharray: '6 3', opacity: 0.9 };
    case 'degraded':
      return { stroke: 'var(--color-warning)', strokeWidth: 2, strokeDasharray: '4 4', opacity: 0.7 };
    case 'error':
      return { stroke: 'var(--color-danger)', strokeWidth: 2, strokeDasharray: '2 4 8 4', opacity: 0.6 };
    default:
      return { stroke: `var(${accentColor})`, strokeWidth: 1.5, strokeDasharray: '4 6', opacity: 0.3 };
  }
}

function AgentEdge({ id, sourceX, sourceY, targetX, targetY, data }: EdgeProps) {
  const d = data as unknown as AgentEdgeData | undefined;
  const status = d?.status ?? 'offline';
  const accentColor = d?.accentColor ?? '--color-accent';
  const [path] = getStraightPath({ sourceX, sourceY, targetX, targetY });
  const style = edgeStyle(status, accentColor);

  return (
    <>
      {/* Background stroke for contrast */}
      <path
        d={path}
        fill="none"
        stroke="var(--color-surface)"
        strokeWidth={style.strokeWidth + 2}
        strokeOpacity={0.8}
      />
      <BaseEdge
        id={id}
        path={path}
        style={style}
      />
      {/* Arrow marker */}
      <polygon
        points={`${targetX - 6},${targetY - 3} ${targetX},${targetY} ${targetX - 6},${targetY + 3}`}
        fill={style.stroke}
        opacity={style.opacity}
      />
    </>
  );
}

export default memo(AgentEdge);
