import { DottedSurface } from '@/components/ui/dotted-surface';

export function FlowParticleBackground() {
  return (
    <div className="fixed inset-0 -z-10">
      <DottedSurface />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[var(--color-bg)]/40 to-[var(--color-bg)] pointer-events-none" />
    </div>
  );
}
