import * as React from 'react';
import { Power, ShieldAlert, Skull, Play, Shield, RefreshCw } from 'lucide-react';
import { Department } from '../types';

interface KillSwitchesProps {
  departments: Department[];
  onGlobalPause: () => void;
  onGlobalRevive: () => void;
  onGlobalKill: () => void;
  onKillToggle: (id: string) => void;
}

export function KillSwitches({
  departments,
  onGlobalPause,
  onGlobalRevive,
  onGlobalKill,
  onKillToggle
}: KillSwitchesProps) {
  const [sliderVal, setSliderVal] = React.useState(0);
  const [isLockdownActive, setIsLockdownActive] = React.useState(false);

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value);
    setSliderVal(val);
    if (val === 100) {
      onGlobalKill();
      setTimeout(() => setSliderVal(0), 1000);
    }
  };

  const handleSliderRelease = () => {
    if (sliderVal < 100) {
      setSliderVal(0);
    }
  };

  const activeCount = departments.filter(d => d.status === 'active' || d.status === 'degraded').length;
  const pausedCount = departments.filter(d => d.status === 'paused').length;
  const killedCount = departments.filter(d => d.status === 'killed').length;

  return (
    <div className="space-y-6 fade-in pb-16 select-none">

      <div className="bg-[var(--color-danger-bg)] border border-[var(--color-danger)]/40 p-5 rounded flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-3 bg-[var(--color-danger)] text-white rounded-full mt-0.5 md:mt-0">
            <Power className="size-6" />
          </div>
          <div>
            <h2 className="text-lg font-heading font-bold text-[var(--color-danger)] tracking-wider">
              Emergency Controls
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)] mt-1 leading-relaxed">
              Warning: These controls immediately stop all agent operations. Use only in emergencies.
            </p>
          </div>
        </div>

        <div className="font-mono text-xs text-[var(--color-text-secondary)] bg-[var(--color-surface-solid)] border border-[var(--color-border)] p-2.5 rounded text-left shrink-0">
          <div>Total Agents: <span className="font-bold text-[var(--color-text)]">{departments.length}</span></div>
          <div className="mt-1 flex items-center justify-between gap-4">
            <span className="text-[var(--color-accent)] font-bold">{activeCount} Active</span>
            <span className="text-[var(--color-warning)] font-bold">{pausedCount} Paused</span>
            <span className="text-[var(--color-danger)] font-bold">{killedCount} Offline</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        <div className="solid-card p-5 rounded space-y-4 lg:col-span-2 flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-mono font-bold text-[var(--color-danger)] uppercase tracking-widest border-b border-[var(--color-border)] pb-2 mb-4">
              Global Controls
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                onClick={onGlobalPause}
                disabled={activeCount === 0}
                className="flex flex-col items-center justify-center p-3 border border-[var(--color-warning)]/30 hover:border-[var(--color-warning)] bg-[var(--color-warning-bg)] hover:bg-[var(--color-warning)]/20 text-[var(--color-warning)] rounded transition-all focus:outline-none disabled:opacity-30 disabled:pointer-events-none text-center"
              >
                <Power className="size-6 mb-2" />
                <span className="font-heading font-bold text-xs uppercase tracking-wider">Pause All</span>
                <span className="text-[9px] text-[var(--color-warning)]/70 mt-1 font-mono">Suspend operations</span>
              </button>

              <button
                onClick={() => {
                  setIsLockdownActive(!isLockdownActive);
                  onGlobalPause();
                }}
                className={`flex flex-col items-center justify-center p-3 border rounded transition-all focus:outline-none text-center ${
                  isLockdownActive 
                    ? 'border-[var(--color-danger)] bg-[var(--color-danger-bg)] text-[var(--color-danger)]' 
                    : 'border-[var(--color-border)] hover:border-[var(--color-danger)]/50 hover:bg-[var(--color-danger-bg)] text-[var(--color-text-secondary)]'
                }`}
              >
                <Shield className="size-6 mb-2 text-[var(--color-danger)]" />
                <span className="font-heading font-bold text-xs uppercase tracking-wider">Lockdown</span>
                <span className="text-[9px] text-[var(--color-danger)]/70 mt-1 font-mono">Block all APIs</span>
              </button>

              <button
                onClick={onGlobalRevive}
                disabled={killedCount === 0 && pausedCount === 0}
                className="flex flex-col items-center justify-center p-3 border border-[var(--color-accent)]/30 hover:border-[var(--color-accent)] bg-[var(--color-accent-bg)] hover:bg-[var(--color-accent)]/10 text-[var(--color-accent)] rounded transition-all focus:outline-none disabled:opacity-30 disabled:pointer-events-none text-center"
              >
                <RefreshCw className="size-6 mb-2" />
                <span className="font-heading font-bold text-xs uppercase tracking-wider">Resume All</span>
                <span className="text-[9px] text-[var(--color-accent)]/70 mt-1 font-mono">Restore all agents</span>
              </button>
            </div>
          </div>

          <p className="text-[10px] text-[var(--color-muted)] font-mono italic leading-relaxed border-t border-[var(--color-border)] pt-3">
            Operations are applied immediately. Changes take effect within seconds.
          </p>
        </div>

        <div className="solid-card p-5 rounded flex flex-col justify-between border-2 border-[var(--color-danger)]/20 bg-[var(--color-danger-bg)]">
          <div>
            <h3 className="text-xs font-mono font-bold text-[var(--color-danger)] uppercase tracking-widest flex items-center gap-1">
              <Skull className="size-4" /> Emergency Stop All
            </h3>
            <p className="text-[11px] text-[var(--color-text-secondary)] leading-relaxed mt-2">
              This immediately terminates all active agents. Manual restart required.
            </p>
          </div>

          <div className="space-y-3.5 pt-4">
            <div className="relative h-12 bg-[var(--color-surface-solid)] border border-[var(--color-danger)]/30 rounded flex items-center justify-center overflow-hidden">
              <div 
                className="absolute left-0 top-0 bottom-0 bg-[var(--color-danger-bg)] border-r border-[var(--color-danger)]/60"
                style={{ width: `${sliderVal}%` }}
              />

              <span className="relative font-heading font-bold text-[10px] tracking-widest text-[var(--color-danger)] uppercase select-none">
                {sliderVal === 100 ? 'Stopping...' : 'Slide to stop all'}
              </span>

              <input
                type="range"
                min="0"
                max="100"
                value={sliderVal}
                onChange={handleSliderChange}
                onMouseUp={handleSliderRelease}
                onTouchEnd={handleSliderRelease}
                className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
              />
            </div>

            <div className="flex items-center justify-between text-[9px] font-mono text-[var(--color-muted)]">
              <span>Idle</span>
              <span>{sliderVal}%</span>
              <span>Safety: On</span>
            </div>
          </div>
        </div>
      </div>

      <div className="solid-card p-5 rounded">
        <h3 className="text-xs font-mono font-bold text-[var(--color-danger)] uppercase tracking-widest border-b border-[var(--color-border)] pb-3 mb-4">
          Per-Agent Controls ({departments.length})
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {departments.map((dept) => {
            const isOffline = dept.status === 'killed';
            const isPaused = dept.status === 'paused';

            let btnTheme = 'border-[var(--color-danger)]/30 bg-[var(--color-danger-bg)] text-[var(--color-danger)] hover:bg-[var(--color-danger)]/20';
            if (isPaused) btnTheme = 'border-[var(--color-warning)]/30 bg-[var(--color-warning-bg)] text-[var(--color-warning)] hover:bg-[var(--color-warning)]/20';
            if (dept.status === 'active' || dept.status === 'degraded') btnTheme = 'border-[var(--color-accent)]/20 hover:border-[var(--color-danger)]/40 text-[var(--color-accent)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)]';

            return (
              <div 
                key={dept.id} 
                className="border border-[var(--color-border)] bg-[var(--color-surface-solid)] p-3.5 rounded flex items-center justify-between gap-3 hover:border-[var(--color-accent)]/30 transition-colors"
              >
                <div className="flex items-center gap-2 max-w-[65%]">
                  <span className="text-xl shrink-0 select-none">{dept.icon}</span>
                  <div className="truncate">
                    <span className="font-heading font-medium text-xs text-[var(--color-text)] uppercase tracking-wide block truncate">
                      {dept.name}
                    </span>
                    <span className="text-[9px] font-mono text-[var(--color-muted)] uppercase tracking-widest block font-bold mt-1">
                      {isOffline ? 'Offline' : isPaused ? 'Paused' : 'Online'}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => onKillToggle(dept.id)}
                  className={`px-2.5 py-1 text-[10px] font-mono font-bold border rounded transition-all active:scale-95 flex items-center gap-1 select-none ${btnTheme}`}
                >
                  <Power className="size-3 shrink-0" />
                  <span>{isOffline ? 'Restore' : 'Stop'}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
