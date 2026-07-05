import * as React from 'react';
import { api } from '../api/client';
import { TrendingUp, Target, BarChart3, Lightbulb, Milestone, DollarSign, RefreshCw } from 'lucide-react';

type GrowthState = import('../../server/growth/types').GrowthState;
type Milestone = import('../../server/growth/types').Milestone;

function formatCurrency(n: number): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
  return `$${n}`;
}

function msToDate(ts: string): string {
  const d = new Date(ts);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const MS_LABELS: Record<string, string> = {
  seed: 'Seed', early: 'Early Traction', series_a: 'Series A',
  series_b: 'Series B', series_c: 'Series C', series_d: 'Series D', ipo: 'IPO',
};

const MS_COLORS: Record<string, string> = {
  completed: 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  on_track: 'bg-blue-100 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
  at_risk: 'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  next: 'bg-violet-100 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-500/30',
  future: 'bg-gray-100 dark:bg-gray-800/30 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-600/30',
};

export function GrowthArchitect() {
  const [state, setState] = React.useState<GrowthState | null>(null);
  const [nextAction, setNextAction] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [arr, setArr] = React.useState(0);
  const [growthRate, setGrowthRate] = React.useState(0);
  const [retention, setRetention] = React.useState(0);
  const [margin, setMargin] = React.useState(0);

  const loadAll = React.useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [s, a] = await Promise.all([
        api.growth.state(),
        api.growth.nextAction(),
      ]);
      setState(s as GrowthState);
      setNextAction((a as { action: string }).action);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load growth data');
    } finally { setLoading(false); }
  }, []);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const handleSnapshot = async () => {
    try {
      const s = state?.snapshots?.[state.snapshots.length - 1];
      await api.growth.snapshot({
        arr: arr || s?.arr || 0,
        mrr: (arr || s?.arr || 0) / 12,
        growthRate: growthRate || s?.growthRate || 0,
        retention: retention || s?.retention || 0,
        grossMargin: margin || s?.grossMargin || 0,
        concentration: 0,
      });
      await loadAll();
    } catch (err) { setError(err instanceof Error ? err.message : 'Snapshot failed'); }
  };

  if (loading) return <div className="text-center py-12 text-sm text-[#8a8075]">Loading Growth Architect...</div>;
  if (error) return <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 p-4 text-xs text-rose-700">{error}</div>;
  if (!state) return <div className="text-center py-12 text-sm text-[#8a8075]">No growth data yet</div>;

  const { config, milestones, currentValuation, currentMultiple, progressPercent, snapshots } = state;
  const lastSnapshot = snapshots?.[snapshots.length - 1];

  return (
    <div className="space-y-6">
      <div className="border-b border-[#e8e4de] dark:border-[#2a2724] pb-3">
        <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
          <TrendingUp className="size-5 text-cyan-500" /> Growth Architect
        </h2>
        <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mt-1">$1B valuation engine — tracking {config.productName || 'your product'}</p>
      </div>

      {/* Valuation Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
          <div className="flex items-center gap-2 text-xs text-[#8a8075] mb-1"><DollarSign className="size-3.5" /> Current Valuation</div>
          <div className="text-xl font-bold text-cyan-600 dark:text-cyan-400">{formatCurrency(currentValuation)}</div>
        </div>
        <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
          <div className="flex items-center gap-2 text-xs text-[#8a8075] mb-1"><Target className="size-3.5" /> Target</div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{formatCurrency(config.targetValuation)}</div>
        </div>
        <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
          <div className="flex items-center gap-2 text-xs text-[#8a8075] mb-1"><BarChart3 className="size-3.5" /> Multiple</div>
          <div className="text-xl font-bold text-violet-600 dark:text-violet-400">{currentMultiple}x</div>
        </div>
        <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
          <div className="flex items-center gap-2 text-xs text-[#8a8075] mb-1"><Milestone className="size-3.5" /> Progress</div>
          <div className="text-xl font-bold text-amber-600 dark:text-amber-400">{progressPercent}%</div>
        </div>
      </div>

      {/* Next Action */}
      {nextAction && (
        <div className="rounded-xl border border-violet-200 dark:border-violet-500/30 bg-violet-50 dark:bg-violet-950/20 p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-violet-700 dark:text-violet-300 mb-1"><Lightbulb className="size-3.5" /> Next Action</div>
          <p className="text-sm text-violet-800 dark:text-violet-200">{nextAction}</p>
        </div>
      )}

      {/* Milestones */}
      <div>
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><Milestone className="size-4" /> Milestones to $1B</h3>
        <div className="space-y-2">
          {milestones.map(ms => (
            <div key={ms.id} className={`rounded-xl border p-3 flex items-center justify-between ${MS_COLORS[ms.status] || MS_COLORS.future}`}>
              <div>
                <div className="text-sm font-medium">{ms.name}</div>
                <div className="text-[10px] opacity-70 mt-0.5">{formatCurrency(ms.revenueTarget)} ARR · {ms.customerTarget.toLocaleString()} customers · {ms.strategy}</div>
              </div>
              <div className="text-right">
                <div className="text-xs font-medium capitalize">{ms.status.replace('_', ' ')}</div>
                <div className="text-[10px] opacity-70">{ms.completedDate ? msToDate(ms.completedDate) : `Target: ${ms.targetDate}`}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Snapshot Input */}
      <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
        <h3 className="text-sm font-semibold mb-3">Record Financial Snapshot</h3>
        <div className="grid grid-cols-3 gap-3 mb-3">
          <div>
            <label className="text-[10px] text-[#8a8075] block mb-1">ARR ($)</label>
            <input type="number" value={arr} onChange={e => setArr(Number(e.target.value))} placeholder={lastSnapshot ? String(lastSnapshot.arr) : '0'} className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-transparent" />
          </div>
          <div>
            <label className="text-[10px] text-[#8a8075] block mb-1">Growth Rate (%)</label>
            <input type="number" value={growthRate} onChange={e => setGrowthRate(Number(e.target.value))} placeholder={lastSnapshot ? String(lastSnapshot.growthRate) : '0'} className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-transparent" />
          </div>
          <div>
            <label className="text-[10px] text-[#8a8075] block mb-1">Retention (%)</label>
            <input type="number" value={retention} onChange={e => setRetention(Number(e.target.value))} placeholder={lastSnapshot ? String(lastSnapshot.retention) : '0'} className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-transparent" />
          </div>
        </div>
        <button onClick={handleSnapshot} className="flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white transition-all">
          <RefreshCw className="size-3.5" /> Record Snapshot
        </button>
      </div>
    </div>
  );
}
