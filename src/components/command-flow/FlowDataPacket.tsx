import * as React from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface FlowDataPacketProps {
  trigger: number;
  accentVar: string;
}

export function FlowDataPacket({ trigger, accentVar }: FlowDataPacketProps) {
  const accentColor = `var(${accentVar.slice(4, -1)})`;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
      <AnimatePresence mode="popLayout">
        {trigger > 0 && (
          <motion.div
            key={trigger}
            className="absolute left-0 top-1/2 size-1.5 rounded-full"
            style={{ backgroundColor: accentColor, boxShadow: `0 0 4px ${accentColor}` }}
            initial={{ x: '-10%', opacity: 0 }}
            animate={{ x: '110%', opacity: [0, 1, 1, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2, ease: 'easeInOut' }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
