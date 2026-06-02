import * as React from 'react';
import type { Department } from '../../types';

interface FlowConnectionLinesProps {
  heads: Department[];
}

function isConnected(status: string): boolean {
  return status === 'active' || status === 'degraded';
}

function statusAccent(status: string, accentVar: string): string {
  if (status === 'active') return `var(${accentVar})`;
  if (status === 'degraded') return 'var(--color-warning)';
  return 'var(--color-muted)';
}

export function FlowConnectionLines({ heads }: FlowConnectionLinesProps) {
  return (
    <div className="relative h-20 sm:h-28">
      <svg
        className="absolute inset-0 w-full h-full"
        viewBox="0 0 500 100"
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          {heads.map((_, i) => (
            <filter key={`glow-${i}`} id={`flow-glow-${i}`}>
              <feGaussianBlur stdDeviation="2" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          ))}
        </defs>

        {heads.map((head, i) => {
          const deptId = head.departmentId || '';
          const deptAccents: Record<string, string> = {
            'exec-ops': '--color-accent',
            'sec-risk': '--color-danger',
            engineering: '--color-warning',
            marketing: '--color-secondary',
            sales: '--color-success',
          };
          const accentVar = deptAccents[deptId] || '--color-accent';
          const accent = statusAccent(head.status, accentVar);
          const connected = isConnected(head.status);
          const x = 50 + i * 100;
          const isEven = i % 2 === 0;
          const midX = 250 + (x - 250) * 0.6;
          const midY = isEven ? 20 : 60;

          return (
            <g key={`flow-path-${head.id}`}>
              <path
                d={`M 250 0 Q ${midX} ${midY}, ${x} 95`}
                fill="none"
                stroke={accent}
                strokeWidth={connected ? 2 : 1}
                strokeOpacity={connected ? 0.7 : 0.15}
                strokeDasharray={connected ? '6 3' : '3 3'}
                filter={connected ? `url(#flow-glow-${i})` : undefined}
              >
                {connected && (
                  <animate
                    attributeName="stroke-dashoffset"
                    from="0"
                    to="-18"
                    dur="1.5s"
                    repeatCount="indefinite"
                  />
                )}
              </path>

              <circle
                cx={250}
                cy={0}
                r={3}
                fill={accent}
                opacity={connected ? 0.8 : 0.2}
              >
                {connected && (
                  <animate attributeName="r" values="3;4;3" dur="2s" repeatCount="indefinite" />
                )}
              </circle>

              <circle
                cx={x}
                cy={95}
                r={4}
                fill={accent}
                opacity={connected ? 1 : 0.25}
                filter={connected ? `url(#flow-glow-${i})` : undefined}
              >
                {connected && (
                  <animate attributeName="r" values="4;5;4" dur="2s" repeatCount="indefinite" />
                )}
              </circle>

              <polygon
                points={`${x - 4},88 ${x + 4},88 ${x},95`}
                fill={accent}
                opacity={connected ? 0.6 : 0.1}
              />
              <polygon
                points={`248,5 252,5 250,10`}
                fill={accent}
                opacity={connected ? 0.4 : 0.1}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
