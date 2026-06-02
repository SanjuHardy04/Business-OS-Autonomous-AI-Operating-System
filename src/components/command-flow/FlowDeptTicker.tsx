import * as React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { LiveLog } from '../../types';

interface FlowDeptTickerProps {
  logs: LiveLog[];
  accentVar: string;
  deptId: string;
}

const logDotColors: Record<string, string> = {
  info: 'var(--color-accent)',
  warning: 'var(--color-warning)',
  error: 'var(--color-danger)',
  security: 'var(--color-secondary)',
  approval: 'var(--color-accent)',
  cost: 'var(--color-success)',
};

export function FlowDeptTicker({ logs }: FlowDeptTickerProps) {
  const scrollRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [logs.length]);

  return (
    <div ref={scrollRef} className="max-h-[60px] overflow-y-auto space-y-0.5 scroll-smooth">
      <AnimatePresence mode="popLayout">
        {logs.length > 0 ? (
          logs.slice(0, 3).map((log, i) => (
            <motion.div
              key={`${log.timestamp}-${log.message.slice(0, 20)}-${i}`}
              initial={{ opacity: 0, x: -6, height: 0 }}
              animate={{ opacity: 1, x: 0, height: 'auto' }}
              exit={{ opacity: 0, x: 6, height: 0 }}
              transition={{ duration: 0.2, delay: i * 0.03, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-start gap-1"
            >
              <span
                className="size-1 rounded-full shrink-0 mt-0.5"
                style={{ backgroundColor: logDotColors[log.type] || 'var(--color-muted)' }}
              />
              <span className="text-[8px] font-mono text-[var(--color-text-secondary)] leading-tight">
                <span className="text-[var(--color-muted)]">[{log.timestamp}]</span> {log.message}
              </span>
            </motion.div>
          ))
        ) : (
          <div className="text-[8px] font-mono text-[var(--color-muted)] italic">
            No recent activity
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
