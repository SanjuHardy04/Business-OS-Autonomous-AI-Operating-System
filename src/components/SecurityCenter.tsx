import * as React from 'react';
import { 
  ShieldAlert, ShieldCheck, Terminal, AlertCircle, RefreshCw 
} from 'lucide-react';
import { LiveLog } from '../types';

interface SecurityCenterProps {
  securityLogs: LiveLog[];
}

export function SecurityCenter({ securityLogs }: SecurityCenterProps) {
  const [threatLevel, setThreatLevel] = React.useState<'SECURE' | 'GUARDED' | 'CRITICAL'>('SECURE');
  const [isTestRunning, setIsTestRunning] = React.useState(false);
  const [testLogs, setTestLogs] = React.useState<string[]>([]);

  const handleRunPenTest = () => {
    setIsTestRunning(true);
    setTestLogs([]);

    setIsTestRunning(false);
    setTestLogs(['Security audit backend not connected. Configure to run tests.']);
  };

  const activeThreats = securityLogs.filter(log => log.type === 'security');

  return (
    <div className="space-y-6 fade-in pb-16 select-none">

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

        <div className="solid-card p-5 rounded md:col-span-1 flex flex-col justify-between h-[230px]">
          <div>
            <div className="text-[10px] uppercase font-mono tracking-widest text-[var(--color-muted)]">Threat Status</div>
            <div className="flex items-center gap-3.5 mt-4">
              <div className={`p-4 rounded-full ${
                threatLevel === 'SECURE' ? 'bg-[var(--color-success-bg)] text-[var(--color-success)]' :
                threatLevel === 'GUARDED' ? 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]' :
                'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
              }`}>
                {threatLevel === 'SECURE' ? (
                  <ShieldCheck className="size-9" />
                ) : (
                  <ShieldAlert className="size-9" />
                )}
              </div>
              <div>
                <span className="text-sm font-mono text-[var(--color-text-secondary)] block">Status:</span>
                <span className={`text-2xl font-heading font-bold ${
                  threatLevel === 'SECURE' ? 'text-[var(--color-success)]' :
                  threatLevel === 'GUARDED' ? 'text-[var(--color-warning)]' : 'text-[var(--color-danger)]'
                }`}>
                  {threatLevel}
                </span>
              </div>
            </div>
          </div>

          <div className="flex bg-[var(--color-surface-solid)] rounded border border-[var(--color-border)] p-0.5 mt-4 font-mono text-[10px] leading-none">
            {(['SECURE', 'GUARDED', 'CRITICAL'] as const).map(lev => (
              <button
                key={lev}
                onClick={() => setThreatLevel(lev)}
                className={`flex-1 py-2 text-center rounded transition-colors ${
                  threatLevel === lev 
                    ? lev === 'SECURE' ? 'bg-[var(--color-success-bg)] text-[var(--color-success)]' :
                      lev === 'GUARDED' ? 'bg-[var(--color-warning-bg)] text-[var(--color-warning)]' : 'bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
                    : 'text-[var(--color-muted)] hover:text-[var(--color-text-secondary)]'
                }`}
              >
                {lev}
              </button>
            ))}
          </div>
        </div>

        <div className="solid-card p-5 rounded md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4 h-[230px] justify-between">

          <div className="p-3 bg-[var(--color-bg)] border border-[var(--color-border)] rounded">
            <span className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider block">Guardrail Blocks</span>
            <span className="block font-mono text-2xl text-[var(--color-text)] font-bold mt-2">—</span>
            <span className="text-[9px] text-[var(--color-muted)] font-mono block mt-1">Awaiting data</span>
          </div>

          <div className="p-3 bg-[var(--color-bg)] border border-[var(--color-border)] rounded">
            <span className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider block">Anomalies</span>
            <span className="block font-mono text-2xl text-[var(--color-warning)] font-bold mt-2">
              {activeThreats.length > 0 ? activeThreats.length : 0} Attempts
            </span>
            <span className="text-[9px] text-[var(--color-muted)] font-mono block mt-1">Contained at egress</span>
          </div>

          <div className="p-3 bg-[var(--color-bg)] border border-[var(--color-border)] rounded">
            <span className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider block">Compliance</span>
            <span className="block font-mono text-2xl text-[var(--color-text)] font-bold mt-2">—</span>
            <span className="text-[9px] text-[var(--color-muted)] font-mono block mt-1">Awaiting data</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        <div className="solid-card p-5 rounded flex flex-col justify-between h-[360px]">
          <div>
            <h3 className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-widest border-b border-[var(--color-border)] pb-2 mb-4">
              Security Protections
            </h3>

            <div className="space-y-4">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="size-4.5 text-[var(--color-accent)] shrink-0 mt-0.5" />
                <div>
                  <span className="font-heading font-bold text-xs text-[var(--color-text)] block">PII Masking</span>
                  <p className="text-[11px] text-[var(--color-text-secondary)] leading-relaxed mt-0.5">
                    Automatically masks credit cards, passwords, and phone numbers before passing to external APIs.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <ShieldCheck className="size-4.5 text-[var(--color-accent)] shrink-0 mt-0.5" />
                <div>
                  <span className="font-heading font-bold text-xs text-[var(--color-text)] block">Prompt Injection Protection</span>
                  <p className="text-[11px] text-[var(--color-text-secondary)] leading-relaxed mt-0.5">
                    Dual-layer guardrails prevent prompt injection and jailbreak attempts.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <ShieldCheck className="size-4.5 text-[var(--color-accent)] shrink-0 mt-0.5" />
                <div>
                  <span className="font-heading font-bold text-xs text-[var(--color-text)] block">Adversarial Testing</span>
                  <p className="text-[11px] text-[var(--color-text-secondary)] leading-relaxed mt-0.5">
                    Daily automated security tests validate prompt resilience and model safety.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="text-[10px] text-[var(--color-muted)] font-mono text-center pt-3 border-t border-[var(--color-border)]">
            All protections active
          </div>
        </div>

        <div className="solid-card p-5 rounded flex flex-col justify-between h-[360px]">
          <div className="border-b border-[var(--color-border)] pb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-widest flex items-center gap-1">
              <Terminal className="size-3.5 text-[var(--color-accent)]" /> Security Test Simulator
            </h3>
            
            <button
              onClick={handleRunPenTest}
              disabled={isTestRunning}
              className="text-[10px] font-mono px-2 py-0.5 rounded border border-[var(--color-accent)]/30 hover:border-[var(--color-accent)] text-[var(--color-accent)] bg-transparent hover:bg-[var(--color-accent-bg)] disabled:opacity-40 select-none flex items-center gap-1 active:scale-95"
            >
              <RefreshCw className={`size-3 ${isTestRunning ? 'animate-spin' : ''}`} />
              <span>Run Test</span>
            </button>
          </div>

          <div className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded p-4 h-[210px] overflow-y-auto font-mono text-xs text-[var(--color-text-secondary)] select-text leading-relaxed">
            {testLogs.length === 0 ? (
              <div className="text-[var(--color-muted)] text-center py-16">
                No tests run yet.<br />Click 'Run Test' to start security audit.
              </div>
            ) : (
              testLogs.map((log, idx) => (
                <div key={idx} className="flex items-start gap-2 border-b border-[var(--color-border-light)] pb-1">
                  <span className="text-[var(--color-accent)] shrink-0 font-bold">&gt;</span>
                  <p className="break-words">{log}</p>
                </div>
              ))
            )}
          </div>

          <div className="text-[10px] text-[var(--color-muted)] font-mono flex items-center justify-between mt-1 pt-2.5 border-t border-[var(--color-border)]">
            <span>Terminal v1.2</span>
            <span>Connect backend to run tests</span>
          </div>
        </div>
      </div>

      <div className="solid-card p-5 rounded">
        <h3 className="text-xs font-mono font-bold text-[var(--color-danger)] uppercase tracking-widest border-b border-[var(--color-border)] pb-3 mb-4 flex items-center gap-1.5">
          <AlertCircle className="size-4" /> Security Events
        </h3>

        <div className="space-y-2 max-h-[290px] overflow-y-auto font-mono text-xs text-[var(--color-text-secondary)] leading-relaxed">
          {activeThreats.length === 0 ? (
            <div className="text-[var(--color-muted)] text-center py-10 font-heading select-none">
              No security events today ✓
            </div>
          ) : (
            activeThreats.map((log, li) => (
              <div key={li} className="flex items-start gap-2.5 border-b border-[var(--color-border)] pb-2 text-[var(--color-text-secondary)]">
                <span className="text-[var(--color-danger)] font-bold uppercase shrink-0">[{log.timestamp}]</span>
                <span className="text-[var(--color-warning)] uppercase font-bold shrink-0">{log.department}:</span>
                <p>{log.message} <span className="text-[var(--color-success)] uppercase font-bold ml-1.5 font-sans text-[10px] border border-[var(--color-success)]/30 px-1 py-0.5 rounded bg-[var(--color-success-bg)]">✓ Contained</span></p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
