import * as React from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface FlowTreeDataFlowProps {
  trigger: number;
  accentColor: string;
  direction: 'down' | 'up';
}

export function FlowTreeDataFlow({ trigger, accentColor, direction }: FlowTreeDataFlowProps) {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
      <AnimatePresence mode="popLayout">
        {trigger > 0 && (
          <motion.div
            key={`packet-${trigger}-${direction}`}
            className="absolute size-1.5 rounded-full"
            style={{
              backgroundColor: accentColor,
              boxShadow: `0 0 6px ${accentColor}`,
              top: direction === 'down' ? '0%' : '100%',
              left: '50%',
            }}
            initial={{ top: direction === 'down' ? '0%' : '100%', opacity: 0 }}
            animate={{
              top: direction === 'down' ? '100%' : '0%',
              opacity: [0, 1, 1, 0],
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2, ease: 'easeInOut' }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
