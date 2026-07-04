import * as React from 'react';
import { RefreshCw, Keyboard, GripVertical, LayoutDashboard, AlertCircle } from 'lucide-react';
import { useDashboard } from './useDashboard';
import { DashboardSkeleton } from './DashboardSkeleton';
import { WIDGETS, WidgetWrapper } from './registry';

const CRITICAL_IDS = new Set(['revenue', 'ai-spend', 'security', 'approvals', 'anomalies']);
const DECISIONS_ID = 'top-decisions';

function formatTime(d: Date): string {
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatDate(d: Date): string {
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function HelpModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md" onClick={onClose}>
      <div className="bg-white dark:bg-[#1a1816] border border-[#2b6f4c]/30 dark:border-[#4ade80]/20 ring-1 ring-black/5 dark:ring-white/5 rounded-2xl p-6 max-w-sm w-full mx-4 shadow-2xl space-y-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2 pb-2 border-b border-[#e8e4de] dark:border-[#2a2724]">
          <Keyboard className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
          <span className="text-sm font-semibold text-[#1c1917] dark:text-[#f0ece6]">Keyboard Shortcuts</span>
        </div>
        <div className="space-y-2 text-xs">
          {[
            ['G then D', 'Go to Dashboard (press G, then D within 1s)'],
            ['R', 'Refresh dashboard data'],
            [',', 'Jump to Settings page'],
            ['.', 'Focus the Refresh button'],
            ['Enter', 'Click the focused element'],
            ['Escape', 'Close panel / blur focus'],
            ['?', 'Toggle this help panel'],
          ].map(([key, desc]) => (
            <div key={key} className="flex items-center gap-3 py-1">
              <kbd className="px-2 py-1 rounded-md border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] font-mono text-[11px] font-medium text-[#1c1917] dark:text-[#f0ece6] min-w-[56px] text-center shadow-sm">{key}</kbd>
              <span className="text-[#57534e] dark:text-[#a8a09a]">{desc}</span>
            </div>
          ))}
        </div>
        <button
          onClick={onClose}
          className="w-full text-xs py-2.5 rounded-lg border border-[#2b6f4c]/30 dark:border-[#4ade80]/30 bg-[#2b6f4c]/5 dark:bg-[#4ade80]/5 text-[#2b6f4c] dark:text-[#4ade80] hover:bg-[#2b6f4c]/10 dark:hover:bg-[#4ade80]/10 font-medium transition-all cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
}

function ErrorBanner({ errors }: { errors: { section: string; message: string }[] }) {
  if (errors.length === 0) return null;
  return (
    <div className="rounded-xl border border-rose-200 dark:border-rose-500/20 bg-rose-50/50 dark:bg-rose-950/10 p-3 space-y-1">
      <div className="flex items-center gap-1.5 text-[10px] font-medium text-rose-500">
        <AlertCircle className="size-3" />
        {errors.length} section{errors.length > 1 ? 's' : ''} unavailable
      </div>
      {errors.slice(0, 3).map(e => (
        <p key={e.section} className="text-[10px] text-rose-400/80 pl-4">• {e.section}: {e.message}</p>
      ))}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-xl border border-dashed border-[var(--color-border)] p-12 text-center space-y-3">
      <LayoutDashboard className="size-8 text-[var(--color-muted)] mx-auto" />
      <p className="text-sm font-medium text-[var(--color-text)]">Dashboard is empty</p>
      <p className="text-xs text-[var(--color-muted)]">Configure API keys in Settings to populate your dashboard with real-time business data.</p>
    </div>
  );
}

export function FounderDashboard({ onNavigate }: { onNavigate?: (view: string) => void }) {
  const { data, loading, lastUpdated, error, stale, refresh } = useDashboard(30_000);
  const [helpOpen, setHelpOpen] = React.useState(false);
  const refreshBtnRef = React.useRef<HTMLButtonElement>(null);
  const seqRef = React.useRef<{ key: string; at: number } | null>(null);

  React.useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === '?') {
        e.preventDefault();
        setHelpOpen(v => !v);
        return;
      }

      if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        refresh();
        return;
      }

      if (e.key === '.') {
        e.preventDefault();
        refreshBtnRef.current?.focus();
        return;
      }

      if (e.key === ',') {
        e.preventDefault();
        onNavigate?.('settings');
        return;
      }

      if (e.key === 'Enter') {
        const active = document.activeElement as HTMLElement;
        if (active && active !== document.body) {
          active.click();
        }
        return;
      }

      if (e.key === 'Escape') {
        setHelpOpen(false);
        (document.activeElement as HTMLElement)?.blur();
        seqRef.current = null;
        return;
      }

      // Two-key sequence: G → D = Go to Dashboard
      if (e.key === 'g' || e.key === 'G') {
        seqRef.current = { key: 'g', at: Date.now() };
        return;
      }
      if ((e.key === 'd' || e.key === 'D') && seqRef.current?.key === 'g' && Date.now() - seqRef.current.at < 1000) {
        e.preventDefault();
        seqRef.current = null;
        onNavigate?.('dashboard');
        return;
      }

      seqRef.current = null;
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [refresh, onNavigate]);

  const criticalWidgets = WIDGETS.filter(w => CRITICAL_IDS.has(w.id));
  const decisionWidget = WIDGETS.find(w => w.id === DECISIONS_ID);
  const supportingWidgets = WIDGETS.filter(w => !CRITICAL_IDS.has(w.id) && w.id !== DECISIONS_ID);

  if (loading && !data) {
    return <DashboardSkeleton />;
  }

  if (!data && error) {
    return (
      <div className="rounded-xl border border-rose-200 dark:border-rose-500/20 bg-rose-50/30 dark:bg-rose-950/10 p-8 text-center space-y-3">
        <AlertCircle className="size-8 text-rose-400 mx-auto" />
        <p className="text-sm font-medium text-rose-700 dark:text-rose-300">Failed to load dashboard</p>
        <p className="text-xs text-rose-500/80">{error}</p>
        <button
          onClick={refresh}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs border border-rose-200 dark:border-rose-500/30 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-all cursor-pointer"
        >
          <RefreshCw className="size-3" /> Retry
        </button>
      </div>
    );
  }

  if (!data) {
    return <EmptyState />;
  }

  return (
    <div className="space-y-4 pt-2" role="region" aria-label="Founder Dashboard" data-dashboard>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-semibold text-[var(--color-text)]">Founder Dashboard</h1>
          <p className="text-[10px] text-[var(--color-muted)] flex items-center gap-1">
            {lastUpdated && <>Last updated: {formatDate(lastUpdated)} at {formatTime(lastUpdated)}</>}
            {stale && <span className="text-amber-500 font-medium ml-1">(stale)</span>}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            ref={refreshBtnRef}
            onClick={refresh}
            disabled={loading}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-[10px] border border-[var(--color-border)] rounded-lg text-[var(--color-text)] hover:bg-[var(--color-surface-secondary)] dark:hover:bg-[#141210] transition-all cursor-pointer disabled:opacity-50"
            aria-label="Refresh dashboard data"
            title="Refresh (R)"
          >
            <RefreshCw className={`size-3 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={() => setHelpOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[10px] border border-[var(--color-border)] rounded-lg text-[var(--color-text)] hover:bg-[var(--color-surface-secondary)] dark:hover:bg-[#141210] transition-all cursor-pointer"
            aria-label="Keyboard shortcuts"
            title="Shortcuts (?)"
          >
            <Keyboard className="size-3" />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-1.5 text-[10px] text-amber-500 bg-amber-50/30 dark:bg-amber-950/10 px-3 py-2 rounded-lg border border-amber-200 dark:border-amber-500/20">
          <AlertCircle className="size-3" /> {error} — data may be incomplete
        </div>
      )}

      {data.errors.length > 0 && <ErrorBanner errors={data.errors} />}

      <section aria-label="Critical metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {criticalWidgets.map(w => (
            <WidgetWrapper key={w.id} widget={w} data={data} />
          ))}
        </div>
      </section>

      <section aria-label="Top decisions">
        {decisionWidget && (
          <WidgetWrapper widget={decisionWidget} data={data} />
        )}
      </section>

      <section aria-label="Supporting metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {supportingWidgets.map(w => (
            <WidgetWrapper key={w.id} widget={w} data={data} />
          ))}
        </div>
      </section>

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}
