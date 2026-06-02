import * as React from 'react';
import { motion } from 'motion/react';
import { Crown, Activity, Clock } from 'lucide-react';
import type { Department } from '../../types';
import { StatusIndicator } from '@/components/indicator';

interface FlowOrchestratorNodeProps {
  orchestrator: Department;
  onOpenDetail: (dept: Department) => void;
}

function statusColor(status: string): 'emerald' | 'amber' | 'rose' {
  if (status === 'active') return 'emerald';
  if (status === 'degraded') return 'amber';
  return 'rose';
}

export function FlowOrchestratorNode({ orchestrator, onOpenDetail }: FlowOrchestratorNodeProps) {
  const isActive = orchestrator.status === 'active' || orchestrator.status === 'degraded';

  return (
    <motion.div
      initial={{ opacity: 0, y: -30, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className="solid-card rounded-xl p-5 relative overflow-hidden"
    >
      {/* Animated border glow when active */}
      {isActive && (
        <motion.div
          className="absolute inset-0 rounded-xl pointer-events-none"
          animate={{ boxShadow: ['0 0 0 0 rgba(251,191,36,0)', '0 0 20px 2px rgba(251,191,36,0.15)', '0 0 0 0 rgba(251,191,36,0)'] }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}

      <div className="absolute inset-0 bg-gradient-to-br from-amber-50/30 to-transparent dark:from-amber-950/10 to-transparent pointer-events-none" />

      <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center gap-4">
        {/* Crown icon with glow */}
        <motion.div
          className="size-16 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center shrink-0"
          animate={
            isActive
              ? { boxShadow: ['0 0 0px rgba(251,191,36,0)', '0 0 16px rgba(251,191,36,0.15)', '0 0 0px rgba(251,191,36,0)'] }
              : {}
          }
          transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
        >
          <Crown className="size-7 text-amber-600 dark:text-amber-400" />
        </motion.div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <motion.span
              className="text-lg font-bold text-[var(--color-text)]"
              animate={isActive ? { color: ['var(--color-text)', 'var(--color-accent)', 'var(--color-text)'] } : {}}
              transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            >
              {orchestrator.name}
            </motion.span>
            <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400 uppercase tracking-widest">
              Master Orchestrator
            </span>
            <span className="text-[10px] font-mono text-[var(--color-muted)] bg-[var(--color-bg)] border border-[var(--color-border)] px-1.5 py-0.5 rounded">
              {orchestrator.model}
            </span>
            <span className="text-[10px] font-mono text-[var(--color-muted)]">
              L{orchestrator.autonomyLevel}
            </span>
          </div>

          <p className="text-xs text-[var(--color-text-secondary)] mt-1 leading-relaxed">
            {orchestrator.role}
          </p>

          <div className="flex items-center gap-4 mt-2.5 text-[10px] font-mono text-[var(--color-muted)] flex-wrap">
            <span className="flex items-center gap-1.5">
              <StatusIndicator
                color={statusColor(orchestrator.status)}
                pulse={orchestrator.status === 'active'}
              />
              {orchestrator.status}
            </span>
            <span className="flex items-center gap-1">
              <Activity className="size-3" />
              {orchestrator.currentTask}
            </span>
            {orchestrator.lastActionTime && (
              <span className="flex items-center gap-1">
                <Clock className="size-3" />
                {orchestrator.lastActionTime}
              </span>
            )}
          </div>
        </div>

        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => onOpenDetail(orchestrator)}
          className="shrink-0 text-[10px] font-mono font-bold px-3 py-1.5 border border-[var(--color-border)] rounded-lg text-[var(--color-accent)] hover:bg-[var(--color-accent-bg)] transition-colors cursor-pointer"
        >
          View Details →
        </motion.button>
      </div>
    </motion.div>
  );
}
