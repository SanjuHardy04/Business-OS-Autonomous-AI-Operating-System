import * as React from 'react';
import { api } from '../../api/client';
import { TrendingUp, Target, DollarSign, Save } from 'lucide-react';

type GrowthState = import('../../../server/growth/types').GrowthState;

export function GrowthSettings() {
  const [state, setState] = React.useState<GrowthState | null>(null);
  const [targetValuation, setTargetValuation] = React.useState(1_000_000_000);
  const [timelineYears, setTimelineYears] = React.useState(10);
  const [baseMultiple, setBaseMultiple] = React.useState(8);
  const [productName, setProductName] = React.useState('');
  const [saveMsg, setSaveMsg] = React.useState('');

  const loadAll = React.useCallback(async () => {
    try {
      const s = await api.growth.state();
      const gs = s as GrowthState;
      setState(gs);
      setTargetValuation(gs.config.targetValuation);
      setTimelineYears(gs.config.timelineYears);
      setBaseMultiple(gs.config.valuationFormula.baseMultiple);
      setProductName(gs.config.productName);
    } catch {}
  }, []);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const handleSave = async () => {
    try {
      await api.growth.updateConfig({
        ...state?.config,
        targetValuation,
        timelineYears,
        productName,
        valuationFormula: { ...state?.config.valuationFormula, baseMultiple },
      });
      setSaveMsg('Growth settings saved');
      setTimeout(() => setSaveMsg(''), 3000);
    } catch { setSaveMsg('Failed to save'); }
  };

  return (
    <div className="space-y-4">
      <div className="border-b border-[#e8e4de] dark:border-[#2a2724] pb-3">
        <h3 className="text-sm font-semibold flex items-center gap-2"><TrendingUp className="size-4 text-cyan-500" /> Growth Settings</h3>
        <p className="text-[10px] text-[#57534e] dark:text-[#a8a09a] mt-0.5">Configure the $1B valuation engine for your product</p>
      </div>

      {card('Target', <Target className="size-4 text-emerald-500" />,
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] text-[#8a8075] block mb-1">Target Valuation ($)</label>
            <input type="number" value={targetValuation} onChange={e => setTargetValuation(Number(e.target.value))} className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-transparent" />
          </div>
          <div>
            <label className="text-[10px] text-[#8a8075] block mb-1">Timeline (years)</label>
            <input type="number" value={timelineYears} onChange={e => setTimelineYears(Number(e.target.value))} className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-transparent" />
          </div>
        </div>
      )}

      {card('Product', <DollarSign className="size-4 text-blue-500" />,
        <div>
          <label className="text-[10px] text-[#8a8075] block mb-1">Product Name</label>
          <input value={productName} onChange={e => setProductName(e.target.value)} placeholder="Aura" className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-transparent" />
        </div>
      )}

      {card('Valuation Formula', <TrendingUp className="size-4 text-violet-500" />,
        <div>
          <label className="text-[10px] text-[#8a8075] block mb-1">Base Multiple (ARR × multiple)</label>
          <input type="number" value={baseMultiple} onChange={e => setBaseMultiple(Number(e.target.value))} className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-transparent" />
          <p className="text-[10px] text-[#8a8075] mt-1">SaaS default: 8×. Higher = more aggressive valuation.</p>
        </div>
      )}

      <button onClick={handleSave} className="flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white transition-all">
        <Save className="size-3.5" /> {saveMsg || 'Save Growth Settings'}
      </button>
    </div>
  );
}

function card(title: string, icon: React.ReactNode, children: React.ReactNode) {
  return (
    <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-[#57534e] dark:text-[#a8a09a] mb-3">{icon} {title}</div>
      {children}
    </div>
  );
}
