import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { motion } from 'motion/react';
import { Crown, Bot, ChevronDown, ChevronRight } from 'lucide-react';
import type { Department } from '../../types';

export interface AgentNodeData {
  agent: Department;
  tier: 'orchestrator' | 'head' | 'worker';
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  [key: string]: unknown;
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

const TIER_SIZES = { orchestrator: 56, head: 44, worker: 28 };

function AgentNode({ data }: NodeProps) {
  const { agent, tier, collapsed, onToggleCollapse } = data as AgentNodeData;
  const size = TIER_SIZES[tier];
  const glow = statusGlow(agent.status);
  const progress = agent.progress >= 0 ? agent.progress : 0;

  return (
    <div className="relative flex flex-col items-center">
      <div
        className={`relative flex items-center justify-center rounded-full border-2 ${statusBorder(agent.status)} bg-[var(--color-surface-solid)]`}
        style={{ width: size, height: size }}
      >
        {/* Status pulse ring */}
        {agent.status === 'active' && (
          <motion.span
            className="absolute inset-0 rounded-full border-2 border-[var(--color-success)]"
            animate={{ opacity: [0.6, 0, 0.6], scale: [1, 1.3, 1] }}
            transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}

        {agent.status === 'error' && (
          <motion.span
            className="absolute inset-0 rounded-full border border-[var(--color-danger)]"
            animate={{ opacity: [1, 0.3, 1], scale: [1, 1.15, 1] }}
            transition={{ duration: 0.8, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}

        <motion.div
          className="flex items-center justify-center"
          animate={
            agent.status === 'active'
              ? { boxShadow: [`0 0 0px ${glow}`, `0 0 12px ${glow}`, `0 0 0px ${glow}`] }
              : agent.status === 'degraded'
                ? { boxShadow: [`0 0 0px ${glow}`, `0 0 8px ${glow}`, `0 0 0px ${glow}`] }
                : { boxShadow: `0 0 3px ${glow}` }
          }
          transition={agent.status === 'active' ? { duration: 2.5, repeat: Infinity, ease: 'easeInOut' } : { duration: 0 }}
        >
          {tier === 'orchestrator' ? (
            <Crown className="size-5 text-amber-400" />
          ) : tier === 'head' ? (
            <Bot className="size-4" />
          ) : (
            agent.icon ? <span className="text-sm leading-none">{agent.icon}</span> : <Bot className="size-3 text-[var(--color-muted)]" />
          )}
        </motion.div>

        {/* Collapse toggle for heads */}
        {tier === 'head' && onToggleCollapse && (
          <button
            type="button"
            className="absolute -bottom-1 -right-1 size-4 flex items-center justify-center rounded-full bg-[var(--color-surface-solid)] border border-[var(--color-border)] text-[var(--color-muted)] cursor-pointer z-10"
            onClick={(e) => { e.stopPropagation(); onToggleCollapse(); }}
          >
            {collapsed ? <ChevronRight className="size-2.5" /> : <ChevronDown className="size-2.5" />}
          </button>
        )}
      </div>

      {/* Labels */}
      {tier !== 'worker' && (
        <div className="mt-1.5 text-center max-w-[120px]">
          <div className="text-[11px] font-bold text-[var(--color-text)] truncate leading-tight">
            {agent.name}
          </div>
          {tier === 'head' && (
            <div className="text-[8px] font-mono text-[var(--color-muted)] truncate mt-0.5">
              {agent.role}
            </div>
          )}
          <div className="text-[7px] font-mono bg-[var(--color-bg)] border border-[var(--color-border)] px-1 rounded mt-0.5 inline-block truncate max-w-full text-[var(--color-muted)]">
            {agent.model.split(' ').slice(0, 2).join(' ')}
          </div>
        </div>
      )}

      {/* Progress bar for workers (tiny, inline with the node) */}
      {tier === 'worker' && (
        <div className="absolute -bottom-1 left-1/2 -translate-x-1/2">
          <div className="w-8 h-1 rounded-full bg-[var(--color-border)] overflow-hidden">
            <motion.div
              className="h-full rounded-full"
              style={{ backgroundColor: `var(${agent.status === 'active' ? '--color-success' : agent.status === 'degraded' ? '--color-warning' : '--color-muted'})` }}
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
            />
          </div>
        </div>
      )}

      {/* React Flow handles */}
      <Handle
        type="target"
        position={Position.Top}
        className="!w-2 !h-2 !border-2 !border-[var(--color-border)] !bg-[var(--color-surface-solid)]"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        className="!w-2 !h-2 !border-2 !border-[var(--color-border)] !bg-[var(--color-surface-solid)]"
      />
    </div>
  );
}

export default memo(AgentNode);
