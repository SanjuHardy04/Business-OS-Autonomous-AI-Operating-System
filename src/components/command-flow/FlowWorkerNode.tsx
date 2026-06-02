import * as React from 'react';
import { motion } from 'motion/react';
import type { Department } from '../../types';
import { StatusIndicator } from '@/components/indicator';

interface FlowWorkerNodeProps {
  worker: Department;
  accentVar: string;
  onOpenDetail: (dept: Department) => void;
}

function statusColor(status: string): 'emerald' | 'amber' | 'rose' | 'sky' {
  if (status === 'active') return 'emerald';
  if (status === 'degraded') return 'amber';
  if (status === 'error') return 'rose';
  return 'sky';
}

export function FlowWorkerNode({ worker, accentVar, onOpenDetail }: FlowWorkerNodeProps) {
  const progress = worker.progress >= 0 ? worker.progress : 0;
  const circumference = 2 * Math.PI * 6;
  const offset = circumference - (progress / 100) * circumference;

  return (
    <motion.button
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      onClick={() => onOpenDetail(worker)}
      className="w-full flex items-center gap-2 px-3.5 py-1.5 hover:bg-[var(--color-accent-bg)]/10 transition-colors text-left cursor-pointer overflow-hidden"
    >
      {/* Mini circular progress ring */}
      <div className="relative size-4 shrink-0">
        <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 16 16">
          <circle cx="8" cy="8" r="6" fill="none" stroke="var(--color-border)" strokeWidth="1.5" />
          <motion.circle
            cx="8" cy="8" r="6"
            fill="none"
            stroke={`var(${accentVar.slice(4, -1)})`}
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
          />
        </svg>
      </div>

      <span className="text-sm shrink-0">{worker.icon}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-[var(--color-text)] truncate">
            {worker.name}
          </span>
          <StatusIndicator
            color={statusColor(worker.status)}
            pulse={worker.status === 'active'}
          />
        </div>
        <span className="text-[8px] font-mono text-[var(--color-muted)] block truncate">
          {worker.role}
        </span>
      </div>
      <span className="text-[8px] font-mono text-[var(--color-muted)] shrink-0">
        {worker.model}
      </span>
    </motion.button>
  );
}
