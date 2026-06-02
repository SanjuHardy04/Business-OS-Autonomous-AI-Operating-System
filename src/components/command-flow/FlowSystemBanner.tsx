import * as React from 'react';
import { motion } from 'motion/react';
import { Wifi, WifiOff, RefreshCw } from 'lucide-react';

interface FlowSystemBannerProps {
  anyOnline: boolean;
  onlineCount: number;
  isPolling: boolean;
}

export function FlowSystemBanner({ anyOnline, onlineCount, isPolling }: FlowSystemBannerProps) {
  if (!anyOnline) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--color-warning-bg)] border border-[var(--color-warning)]/20 text-[10px] font-mono text-[var(--color-warning)] mb-6"
      >
        <WifiOff className="size-3.5 shrink-0" />
        <span>All agents offline. Configure API keys to activate the command flow.</span>
        <RefreshCw className="size-3 ml-auto animate-spin" />
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--color-accent-bg)] border border-[var(--color-accent)]/20 text-[10px] font-mono text-[var(--color-accent)] mb-6"
    >
      <motion.div
        animate={{ rotate: [0, 10, -10, 0] }}
        transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
      >
        <Wifi className="size-3.5 shrink-0" />
      </motion.div>
      <span>{onlineCount} agents online · Command flow active</span>
      <span className="ml-auto flex items-center gap-1">
        <motion.span
          className="size-1.5 rounded-full bg-[var(--color-accent)]"
          animate={{ opacity: [1, 0.3, 1], scale: [1, 0.8, 1] }}
          transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
        />
        {isPolling ? 'Live' : 'Connected'}
      </span>
    </motion.div>
  );
}
