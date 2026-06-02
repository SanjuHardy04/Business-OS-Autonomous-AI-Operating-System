import * as React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { LiveLog } from '../../types';

interface FlowLogTickerProps {
  logs: LiveLog[];
  accentVar: string;
}

const logColors: Record<string, string> = {
  info: 'var(--color-accent)',
  warning: 'var(--color-warning)',
  error: 'var(--color-danger)',
  security: 'var(--color-secondary)',
  approval: 'var(--color-accent)',
  cost: 'var(--color-success)',
};

const logBgColors: Record<string, string> = {
  info: 'var(--color-accent-bg)',
  warning: 'var(--color-warning-bg)',
  error: 'var(--color-danger-bg)',
  security: 'var(--color-secondary-bg)',
  approval: 'var(--color-accent-bg)',
  cost: 'var(--color-success-bg)',
};

export function FlowLogTicker({ logs }: FlowLogTickerProps) {
  const scrollRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [logs.length]);

  return (
    <div className="border-t border-[var(--color-border)]">
      <div className="px-3.5 pt-2 pb-1">
        <span className="text-[8px] font-mono font-bold text-[var(--color-muted)] uppercase tracking-widest">
          Recent
        </span>
      </div>
      <div ref={scrollRef} className="px-3.5 pb-2 max-h-[72px] overflow-y-auto space-y-0.5 scroll-smooth">
        <AnimatePresence mode="popLayout">
          {logs.length > 0 ? (
            logs.slice(0, 3).map((log, i) => (
              <motion.div
                key={`${log.timestamp}-${i}`}
                initial={{ opacity: 0, x: -8, height: 0 }}
                animate={{ opacity: 1, x: 0, height: 'auto' }}
                exit={{ opacity: 0, x: 8, height: 0 }}
                transition={{ duration: 0.25, delay: i * 0.05, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-start gap-1.5"
              >
                <span
                  className="size-1.5 rounded-full shrink-0 mt-0.5"
                  style={{ backgroundColor: logColors[log.type] || 'var(--color-muted)' }}
                />
                <span className="text-[9px] font-mono text-[var(--color-text-secondary)] leading-relaxed">
                  <span className="text-[var(--color-muted)]">[{log.timestamp}]</span>{' '}
                  {log.message}
                </span>
              </motion.div>
            ))
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-[9px] font-mono text-[var(--color-muted)] italic"
            >
              No recent activity
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
