import * as React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, ChevronRight, Users } from 'lucide-react';
import type { Department, LiveLog } from '../../types';
import { StatusIndicator } from '@/components/indicator';
import { FlowWorkerNode } from './FlowWorkerNode';
import { FlowDataPacket } from './FlowDataPacket';
import { FlowLogTicker } from './FlowLogTicker';

interface FlowDepartmentProps {
  head: Department;
  workers: Department[];
  logs: LiveLog[];
  accentVar: string;
  accentIcon: React.ReactNode;
  index: number;
  onOpenDetail: (dept: Department) => void;
}

function statusColor(status: string): 'emerald' | 'amber' | 'rose' | 'sky' {
  if (status === 'active') return 'emerald';
  if (status === 'degraded') return 'amber';
  if (status === 'error') return 'rose';
  return 'sky';
}

function isConnected(status: string): boolean {
  return status === 'active' || status === 'degraded';
}

export function FlowDepartment({
  head,
  workers,
  logs,
  accentVar,
  accentIcon,
  index,
  onOpenDetail,
}: FlowDepartmentProps) {
  const [expanded, setExpanded] = React.useState(true);
  const [packetTrigger, setPacketTrigger] = React.useState(0);
  const prevLogsLen = React.useRef(logs.length);
  const connected = isConnected(head.status);

  React.useEffect(() => {
    if (logs.length > prevLogsLen.current) {
      setPacketTrigger(n => n + 1);
    }
    prevLogsLen.current = logs.length;
  }, [logs.length]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.1 * index, ease: [0.16, 1, 0.3, 1] }}
      className="solid-card rounded-xl overflow-hidden flex flex-col relative"
      style={{
        borderColor: connected ? `${accentVar}30` : undefined,
      }}
    >
      {/* Animated border glow when active */}
      {connected && (
        <motion.div
          className="absolute inset-0 rounded-xl pointer-events-none"
          animate={{
            boxShadow: [
              `0 0 0 0 ${accentVar}00`,
              `0 0 12px 1px ${accentVar}15`,
              `0 0 0 0 ${accentVar}00`,
            ],
          }}
          transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
        />
      )}

      {/* Top connection indicator */}
      <div
        className="absolute -top-0.5 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full"
        style={{
          backgroundColor: connected ? `var(${accentVar.slice(4, -1)})` : 'var(--color-border)',
          opacity: connected ? 0.6 : 0.3,
        }}
      />

      {/* Head Card Header */}
      <motion.button
        whileHover={{ scale: 1.01 }}
        whileTap={{ scale: 0.99 }}
        onClick={() => onOpenDetail(head)}
        className="p-3.5 border-b border-[var(--color-border)] text-left hover:bg-[var(--color-accent-bg)]/10 transition-colors cursor-pointer relative z-10"
      >
        <div className="flex items-center gap-2.5">
          <motion.div
            className="size-9 rounded-lg flex items-center justify-center shrink-0 text-sm border"
            style={{
              backgroundColor: `${accentVar}10`,
              borderColor: `${accentVar}25`,
              color: `var(${accentVar.slice(4, -1)})`,
            }}
            animate={
              connected
                ? { boxShadow: [`0 0 0px ${accentVar}00`, `0 0 10px ${accentVar}20`, `0 0 0px ${accentVar}00`] }
                : {}
            }
            transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
          >
            {accentIcon}
          </motion.div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <motion.span
                className="text-sm font-bold text-[var(--color-text)] truncate"
                animate={connected ? { color: ['var(--color-text)', `var(${accentVar.slice(4, -1)})`, 'var(--color-text)'] } : {}}
                transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
              >
                {head.name}
              </motion.span>
              <StatusIndicator
                color={statusColor(head.status)}
                pulse={head.status === 'active'}
              />
            </div>
            <span className="text-[9px] font-mono text-[var(--color-muted)] block truncate">
              {head.role}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 mt-2 text-[9px] font-mono text-[var(--color-muted)]">
          <span className="border border-[var(--color-border)] px-1 rounded bg-[var(--color-bg)] truncate max-w-[80px]">
            {head.model}
          </span>
          <span>L{head.autonomyLevel}</span>
          <span className="ml-auto text-[var(--color-accent)] flex items-center gap-1">
            <Users className="size-2.5" /> {workers.length}
          </span>
        </div>
      </motion.button>

      {/* Data packet animation layer */}
      {connected && <FlowDataPacket trigger={packetTrigger} accentVar={accentVar} />}

      {/* Internal head→worker SVG connections */}
      {workers.length > 0 && connected && (
        <div className="relative h-12 mx-3.5">
          <svg className="absolute inset-0 w-full h-full" viewBox="0 0 200 48" preserveAspectRatio="xMidYMid meet">
            {workers.slice(0, 6).map((_, wi) => {
              const xLeft = 10;
              const xRight = 190;
              const yTop = 0;
              const yBottom = 46;
              const yMid = yTop + ((yBottom - yTop) / Math.min(workers.length, 6)) * (wi + 0.5);
              return (
                <g key={`dept-internal-${wi}`}>
                  <path
                    d={`M ${xLeft} ${yTop} Q ${xLeft + 30} ${yMid}, ${xRight} ${yBottom}`}
                    fill="none"
                    stroke={`var(${accentVar.slice(4, -1)})`}
                    strokeWidth={1}
                    strokeOpacity={0.25}
                    strokeDasharray="3 2"
                  >
                    <animate attributeName="stroke-dashoffset" from="0" to="-15" dur="2s" repeatCount="indefinite" />
                  </path>
                  <circle cx={xLeft} cy={yTop} r={2} fill={`var(${accentVar.slice(4, -1)})`} opacity={0.4} />
                  <circle cx={xRight} cy={yBottom} r={2} fill={`var(${accentVar.slice(4, -1)})`} opacity={0.4} />
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {/* Workers List */}
      <div className="flex-1 min-h-0">
        {workers.length === 0 ? (
          <div className="text-center py-6 text-[9px] font-mono text-[var(--color-muted)]">
            No workers assigned
          </div>
        ) : (
          <div className="divide-y divide-[var(--color-border-light)]">
            <AnimatePresence initial={false}>
              {(expanded ? workers : workers.slice(0, 3)).map((worker) => (
                <div key={worker.id} className="contents">
                  <FlowWorkerNode
                    worker={worker}
                    accentVar={accentVar}
                    onOpenDetail={onOpenDetail}
                  />
                </div>
              ))}
            </AnimatePresence>
          </div>
        )}

        {workers.length > 3 && (
          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={() => setExpanded(!expanded)}
            className="w-full flex items-center justify-center gap-1 py-1.5 text-[9px] font-mono text-[var(--color-muted)] hover:bg-[var(--color-bg)] transition-colors border-t border-[var(--color-border-light)] cursor-pointer"
          >
            {expanded ? (
              <>
                Show less <ChevronDown className="size-3" />
              </>
            ) : (
              <>
                {workers.length - 3} more workers <ChevronRight className="size-3" />
              </>
            )}
          </motion.button>
        )}
      </div>

      {/* Per-department log ticker */}
      <FlowLogTicker logs={logs} accentVar={accentVar} />
    </motion.div>
  );
}
