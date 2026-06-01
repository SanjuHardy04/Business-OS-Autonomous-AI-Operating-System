import * as React from 'react';
import { CreditCard, RefreshCw, TrendingDown } from 'lucide-react';
import { Department } from '../types';

interface FinOpsOverviewProps {
  departments: Department[];
  onUpdateBudget: (id: string, budget: number) => void;
}

export function FinOpsOverview({ departments, onUpdateBudget }: FinOpsOverviewProps) {
  const [budgetValues, setBudgetValues] = React.useState<Record<string, number>>({});
  const [isSavedMap, setIsSavedMap] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    const vals: Record<string, number> = {};
    departments.forEach(d => {
      vals[d.id] = d.dailyBudget;
    });
    setBudgetValues(vals);
  }, [departments]);

  const handleSliderChange = (id: string, val: number) => {
    setBudgetValues(prev => ({
      ...prev,
      [id]: val
    }));
  };

  const handleApplySingleBudget = (id: string) => {
    const newVal = budgetValues[id];
    if (newVal === undefined) return;
    onUpdateBudget(id, newVal);
    
    setIsSavedMap(prev => ({ ...prev, [id]: true }));
    setTimeout(() => {
      setIsSavedMap(prev => ({ ...prev, [id]: false }));
    }, 2000);
  };

  const totalSpendToday = departments.reduce((acc, d) => acc + d.costToday, 0);
  const totalBudgetToday = departments.reduce((acc, d) => acc + d.dailyBudget, 0);
  const optimizationRate = departments.length > 0 ? Math.round((1 - totalSpendToday / (totalBudgetToday || 1)) * 100) : 0;

  return (
    <div className="space-y-6 fade-in pb-16 select-none">

      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[var(--color-border)] pb-4 gap-3">
        <div>
          <h2 className="text-xl font-heading font-bold text-[var(--color-accent)] tracking-widest uppercase flex items-center gap-2">
            <CreditCard className="size-5" /> Costs & Budgets
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)] font-mono mt-0.5">Manage per-agent spending limits</p>
        </div>

        <div className="bg-[var(--color-surface-solid)] border border-[var(--color-border)] rounded px-3 py-1 text-[11px] font-mono text-[var(--color-text-secondary)]">
          Reserve Balance: <span className="font-bold text-[var(--color-text)]">—</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="solid-card p-4.5 rounded">
          <div className="text-[10px] uppercase font-mono tracking-widest text-[var(--color-muted)]">Today's Spend</div>
          <div className="text-3xl font-mono text-[var(--color-accent)] font-bold mt-2">${totalSpendToday.toFixed(2)}</div>
          <div className="text-[10px] text-[var(--color-muted)] font-mono mt-1">
            Across {departments.length} agents
          </div>
        </div>

        <div className="solid-card p-4.5 rounded">
          <div className="text-[10px] uppercase font-mono tracking-widest text-[var(--color-muted)]">Daily Budget Cap</div>
          <div className="text-3xl font-mono text-[var(--color-secondary)] font-bold mt-2">${totalBudgetToday.toFixed(0)}</div>
          <div className="text-[10px] text-[var(--color-text-secondary)] font-mono mt-1">Maximum allowed per day</div>
        </div>

        <div className="solid-card p-4.5 rounded">
          <div className="text-[10px] uppercase font-mono tracking-widest text-[var(--color-muted)]">Efficiency Rate</div>
          <div className="text-3xl font-mono text-[var(--color-success)] font-bold mt-2">{optimizationRate}%</div>
          <div className="text-[10px] text-[var(--color-muted)] font-mono mt-1 flex items-center gap-1.5">
            <TrendingDown className="size-3" /> Awaiting data
          </div>
        </div>

        <div className="solid-card p-4.5 rounded">
          <div className="text-[10px] uppercase font-mono tracking-widest text-[var(--color-muted)]">Projected Savings</div>
          <div className="text-3xl font-mono text-[var(--color-text)] font-bold mt-2">$0</div>
          <div className="text-[10px] text-[var(--color-muted)] font-mono mt-1">Annual run-rate</div>
        </div>
      </div>

      <div className="solid-card p-5 rounded">
        <h3 className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-widest border-b border-[var(--color-border)] pb-3 mb-4 flex justify-between items-center mr-1">
          <span>Daily Budget Controls ({departments.length})</span>
          <span className="text-[9.5px] font-mono text-[var(--color-muted)] font-bold">Adjust & Apply</span>
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 max-h-[480px] overflow-y-auto pr-1">
          {departments.map((dept) => {
            const currentVal = budgetValues[dept.id] ?? dept.dailyBudget;
            const spendPercentage = Math.round((dept.costToday / currentVal) * 100);
            const isSaved = isSavedMap[dept.id] || false;

            return (
              <div 
                key={dept.id}
                className="border border-[var(--color-border)] bg-[var(--color-surface-solid)] p-4 rounded hover:border-[var(--color-accent)]/30 transition-all space-y-3.5"
              >
                <div className="flex items-center justify-between border-b border-[var(--color-border-light)] pb-2">
                  <div className="flex items-center gap-2 max-w-[70%]">
                    <span className="text-lg shrink-0">{dept.icon}</span>
                    <span className="font-heading font-bold text-xs uppercase text-[var(--color-text)] truncate">{dept.name}</span>
                  </div>
                  <span className="text-[10px] font-mono text-[var(--color-muted)]">L{dept.autonomyLevel}</span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[10px] font-mono border border-[var(--color-border)] bg-[var(--color-bg)] p-2 rounded text-[var(--color-text-secondary)]">
                  <div>
                    <span>Spent Today:</span>
                    <span className="block text-[var(--color-text)] font-bold mt-0.5">${dept.costToday.toFixed(2)}</span>
                  </div>
                  <div>
                    <span>Budget Used:</span>
                    <span className={`block font-bold mt-0.5 ${spendPercentage > 85 ? 'text-[var(--color-danger)]' : 'text-[var(--color-accent)]'}`}>
                      {spendPercentage}%
                    </span>
                  </div>
                </div>

                <div className="space-y-1 pt-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono text-[var(--color-muted)] font-bold">
                    <span>Daily Limit:</span>
                    <span className="text-[var(--color-accent)]">${currentVal.toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="150"
                    step="1"
                    value={currentVal}
                    onChange={(e) => handleSliderChange(dept.id, parseFloat(e.target.value))}
                    className="w-full accent-[var(--color-accent)] h-1.5 rounded-full cursor-pointer bg-[var(--color-border)]"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleApplySingleBudget(dept.id)}
                  className={`w-full py-1 text-center font-mono text-[10px] font-bold border rounded transition-all active:scale-95 flex items-center justify-center gap-1.5 focus:outline-none ${
                    isSaved 
                      ? 'border-[var(--color-success)] bg-[var(--color-success-bg)] text-[var(--color-success)]' 
                      : 'border-[var(--color-accent)]/30 bg-[var(--color-accent-bg)] hover:bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
                  }`}
                >
                  <RefreshCw className={`size-3 shrink-0 ${isSaved ? 'animate-bounce' : ''}`} />
                  <span>{isSaved ? 'Applied ✓' : 'Apply Budget'}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
