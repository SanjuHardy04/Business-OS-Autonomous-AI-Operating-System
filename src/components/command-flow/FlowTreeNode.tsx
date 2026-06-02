import * as React from 'react';
import { motion } from 'motion/react';
import { Crown, Bot, Activity, Shield, Globe, Zap, Cpu, Users, AlertTriangle } from 'lucide-react';
import type { Department } from '../../types';

type Tier = 'orchestrator' | 'head' | 'worker';

interface FlowTreeNodeProps {
  agent: Department;
  tier: Tier;
  x: number;
  y: number;
  nodeSize: number;
  compact?: boolean;
  onOpenDetail?: (dept: Department) => void;
}

function statusGlow(status: string): string {
  switch (status) {
    case 'active': return 'rgba(74,222,128,0.6)';
    case 'degraded': return 'rgba(251,191,36,0.6)';
    case 'error': return 'rgba(239,68,68,0.6)';
    case 'paused': return 'rgba(135,128,122,0.4)';
    default: return 'rgba(135,128,122,0.2)';
  }
}

function statusBorder(status: string): string {
  switch (status) {
    case 'active': return 'border-[var(--color-success)]';
    case 'degraded': return 'border-[var(--color-warning)]';
    case 'error': return 'border-[var(--color-danger)]';
    case 'paused': return 'border-[var(--color-muted)]';
    default: return 'border-[var(--color-border)]';
  }
}

const TIER_ICONS: Record<string, React.ReactNode> = {
  orchestrator: <Crown className="size-5 text-amber-400" />,
  head: <Bot className="size-4" />,
  worker: null,
};

export function FlowTreeNode({ agent, tier, x, y, nodeSize, compact = false, onOpenDetail }: FlowTreeNodeProps) {
  const isClickable = !!onOpenDetail;
  const progress = agent.progress >= 0 ? agent.progress : 0;
  const circumference = 2 * Math.PI * (nodeSize * 0.2);
  const offset = circumference - (progress / 100) * circumference;
  const glow = statusGlow(agent.status);

  const content = (
    <div
      className="relative flex flex-col items-center"
      style={{ width: nodeSize + 80, transform: `translate(${x}px, ${y}px)` }}
    >
      {/* Node circle with glow */}
      <motion.div
        className={`relative flex items-center justify-center rounded-full border-2 ${statusBorder(agent.status)} bg-[var(--color-surface-solid)] cursor-pointer`}
        style={{ width: nodeSize, height: nodeSize }}
        whileHover={isClickable ? { scale: 1.08 } : undefined}
        whileTap={isClickable ? { scale: 0.95 } : undefined}
        animate={
          agent.status === 'active'
            ? { boxShadow: [`0 0 0px ${glow}`, `0 0 12px ${glow}`, `0 0 0px ${glow}`] }
            : agent.status === 'degraded'
              ? { boxShadow: [`0 0 0px ${glow}`, `0 0 8px ${glow}`, `0 0 0px ${glow}`] }
              : { boxShadow: `0 0 3px ${glow}` }
        }
        transition={agent.status === 'active' ? { duration: 2.5, repeat: Infinity, ease: 'easeInOut' } : { duration: 0 }}
      >
        {/* Status pulse ring for active */}
        {agent.status === 'active' && (
          <motion.span
            className="absolute inset-0 rounded-full border-2 border-[var(--color-success)]"
            animate={{ opacity: [0.6, 0, 0.6], scale: [1, 1.3, 1] }}
            transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}

        {/* Error ring */}
        {agent.status === 'error' && (
          <motion.span
            className="absolute inset-0 rounded-full border border-[var(--color-danger)]"
            animate={{ opacity: [1, 0.3, 1], scale: [1, 1.15, 1] }}
            transition={{ duration: 0.8, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}

        {/* Icon */}
        {tier === 'orchestrator' ? TIER_ICONS.orchestrator : tier === 'head' ? TIER_ICONS.head : (
          agent.icon ? <span className="text-sm leading-none">{agent.icon}</span> : <Bot className="size-3 text-[var(--color-muted)]" />
        )}
      </motion.div>

      {/* Labels below node */}
      {!compact && (
        <div className="mt-1.5 text-center min-w-0 max-w-[120px]">
          {/* Name */}
          <div className="text-[11px] font-bold text-[var(--color-text)] truncate leading-tight">
            {agent.name}
          </div>

          {/* Role / department */}
          {tier !== 'worker' && (
            <div className="text-[8px] font-mono text-[var(--color-muted)] truncate mt-0.5">
              {agent.role}
            </div>
          )}

          {/* Mini progress bar */}
          {tier === 'worker' && (
            <div className="flex items-center gap-1 mt-0.5 justify-center">
              <div className="w-12 h-1.5 rounded-full bg-[var(--color-border)] overflow-hidden">
                <motion.div
                  className="h-full rounded-full"
                  style={{ backgroundColor: `var(${agent.status === 'active' ? '--color-success' : agent.status === 'degraded' ? '--color-warning' : '--color-muted'})` }}
                  initial={{ width: 0 }}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.8, ease: 'easeOut' }}
                />
              </div>
              <span className="text-[8px] font-mono text-[var(--color-muted)]">{progress}%</span>
            </div>
          )}

          {/* Cost */}
          {tier === 'worker' && (
            <div className="text-[8px] font-mono text-[var(--color-muted)] mt-0.5">
              ${agent.costToday.toFixed(2)}
            </div>
          )}

          {/* Model badge */}
          {tier !== 'orchestrator' && (
            <div className="text-[7px] font-mono bg-[var(--color-bg)] border border-[var(--color-border)] px-1 rounded mt-0.5 inline-block truncate max-w-full text-[var(--color-muted)]">
              {agent.model.split(' ').slice(0, 2).join(' ')}
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (isClickable) {
    return (
      <button type="button" onClick={() => onOpenDetail(agent)} className="absolute top-0 left-0 bg-transparent border-none p-0 cursor-pointer">
        {content}
      </button>
    );
  }

  return (
    <div className="absolute top-0 left-0 pointer-events-none">
      {content}
    </div>
  );
}
