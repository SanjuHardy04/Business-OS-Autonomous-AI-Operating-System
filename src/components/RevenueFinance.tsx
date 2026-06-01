import * as React from 'react';
import { 
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend, BarChart, Bar, CartesianGrid 
} from 'recharts';
import { Coins } from 'lucide-react';
import { Department } from '../types';

interface RevenueFinanceProps {
  departments: Department[];
}



export function RevenueFinance({ departments }: RevenueFinanceProps) {
  const [period, setPeriod] = React.useState<'TODAY' | '7D' | '30D' | '90D' | 'YTD'>('30D');

  const revenueChartData: { name: string; revenue: number }[] = [];

  const channelBreakdownData: { name: string; value: number; percentage: number }[] = [];

  const providerCosts: { name: string; cost: number; percentage: number }[] = [];

  const deptCostRanking = React.useMemo(() => {
    return [...departments]
      .filter(d => d.costToday > 0)
      .sort((a, b) => b.costToday - a.costToday);
  }, [departments]);

  return (
    <div className="space-y-6 fade-in pb-16 select-none">

      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[var(--color-border)] pb-4 gap-3">
        <div>
          <h2 className="text-xl font-heading font-bold text-[var(--color-accent)] tracking-widest uppercase flex items-center gap-2">
            <Coins className="size-5" /> Revenue & Finance
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)] font-mono mt-0.5">Financial overview and cost analytics</p>
        </div>

        <div className="flex bg-[var(--color-surface-solid)] rounded border border-[var(--color-border)] p-0.5 self-start">
          {(['TODAY', '7D', '30D', '90D', 'YTD'] as const).map(p => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`text-xs font-mono px-3 py-1 rounded transition-colors ${
                period === p ? 'bg-[var(--color-accent-bg)] text-[var(--color-accent)]' : 'text-[var(--color-muted)] hover:text-[var(--color-text-secondary)]'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="solid-card p-4.5 rounded">
            <div className="text-[10px] uppercase font-mono tracking-widest text-[var(--color-muted)]">Total Revenue (MTD)</div>
            <div className="text-3xl font-mono text-[var(--color-accent)] font-bold mt-2">$0</div>
            <div className="text-[10px] text-[var(--color-muted)] font-mono mt-1">Awaiting data</div>
          </div>

          <div className="solid-card p-4.5 rounded">
            <div className="text-[10px] uppercase font-mono tracking-widest text-[var(--color-muted)]">MRR</div>
            <div className="text-3xl font-mono text-[var(--color-secondary)] font-bold mt-2">$0</div>
            <div className="text-[10px] text-[var(--color-muted)] font-mono mt-1">Awaiting data</div>
          </div>

          <div className="solid-card p-4.5 rounded">
            <div className="text-[10px] uppercase font-mono tracking-widest text-[var(--color-muted)]">Projected ARR</div>
            <div className="text-3xl font-mono text-[var(--color-text)] font-bold mt-2">$0</div>
            <div className="text-[10px] text-[var(--color-muted)] font-mono mt-1">Awaiting data</div>
          </div>

          <div className="solid-card p-4.5 rounded">
            <div className="text-[10px] uppercase font-mono tracking-widest text-[var(--color-muted)]">Gross Margin</div>
            <div className="text-3xl font-mono text-[var(--color-text)] font-bold mt-2">—</div>
            <div className="text-[10px] text-[var(--color-muted)] font-mono mt-1">Awaiting data</div>
          </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="solid-card p-5 rounded lg:col-span-2 h-[350px] flex flex-col justify-between">
          <div className="flex justify-between items-center border-b border-[var(--color-border)] pb-3 mb-3">
            <span className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-widest">
              Revenue Over Time
            </span>
            <span className="text-[10px] font-mono text-[var(--color-muted)]">USD</span>
          </div>

          <div className="flex items-center justify-center h-[240px]">
            {revenueChartData.length === 0 ? (
              <div className="text-center text-[var(--color-muted)] font-mono text-xs">
                No revenue data yet. Connect billing to display charts.
              </div>
            ) : (
            <div className="w-full h-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="accentGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2b6f4c" stopOpacity={0.25}/>
                    <stop offset="95%" stopColor="#2b6f4c" stopOpacity={0.0}/>
                  </linearGradient>
                </defs>
                <XAxis 
                  dataKey="name" 
                  stroke="#8a8075" 
                  fontSize={10} 
                  fontFamily="Inter, sans-serif" 
                  tickLine={false} 
                />
                <YAxis 
                  stroke="#8a8075" 
                  fontSize={10} 
                  fontFamily="Inter, sans-serif" 
                  tickLine={false} 
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#ffffff', 
                    borderColor: '#e8e4de', 
                    color: '#1c1917',
                    fontFamily: 'Inter, sans-serif',
                    borderRadius: '8px'
                  }} 
                />
                <Area 
                  type="monotone" 
                  dataKey="revenue" 
                  stroke="#2b6f4c" 
                  strokeWidth={2}
                  fillOpacity={1} 
                  fill="url(#accentGradient)" 
                />
              </AreaChart>
            </ResponsiveContainer>
            </div>
            )}
          </div>
        </div>

        <div className="solid-card p-5 rounded h-[350px] flex flex-col justify-between">
          <div className="border-b border-[var(--color-border)] pb-3">
            <span className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-widest">
              Revenue by Channel
            </span>
          </div>

          <div className="flex items-center justify-center h-full text-center text-[var(--color-muted)] font-mono text-xs">
            Channel data will appear when billing is connected.
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="solid-card p-5 rounded space-y-4">
          <div className="border-b border-[var(--color-border)] pb-3">
            <span className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-widest block">
              API Cost Distribution (Per Day)
            </span>
          </div>

          <div className="flex items-center justify-center h-32 text-center text-[var(--color-muted)] font-mono text-xs">
            API cost data will appear when agents are active.
          </div>
        </div>

        <div className="solid-card p-5 rounded flex flex-col justify-between h-full min-h-[290px]">
          <div className="border-b border-[var(--color-border)] pb-3">
            <span className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-widest block">
              Cost by Department
            </span>
          </div>

          <div className="space-y-3 pt-2 max-h-[190px] overflow-y-auto pr-1">
            {deptCostRanking.map((dept) => {
              const capUsedPct = Math.round((dept.costToday / dept.dailyBudget) * 100);
              return (
                <div key={dept.id} className="flex items-center justify-between font-mono text-xs border-b border-[var(--color-border)] pb-1.5 last:border-none">
                  <div className="flex items-center gap-2">
                    <span className="text-sm shrink-0">{dept.icon}</span>
                    <span className="font-bold text-[var(--color-text)]">{dept.name}</span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-[var(--color-text)]">${dept.costToday.toFixed(2)}</span>
                    <span className="text-[10px] text-[var(--color-muted)] block">{capUsedPct}% used</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="solid-card p-5 rounded">
        <h3 className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-widest border-b border-[var(--color-border)] pb-2 mb-4">
          Unit Economics
        </h3>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 text-center font-heading">
          <div className="p-3 bg-[var(--color-bg)] border border-[var(--color-border)] rounded">
            <span className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider block">CAC</span>
            <span className="block font-mono text-xl text-[var(--color-text)] font-bold mt-1.5">—</span>
            <span className="text-[9px] text-[var(--color-muted)] font-mono block mt-1">Awaiting data</span>
          </div>

          <div className="p-3 bg-[var(--color-bg)] border border-[var(--color-border)] rounded">
            <span className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider block">LTV</span>
            <span className="block font-mono text-xl text-[var(--color-text)] font-bold mt-1.5">—</span>
            <span className="text-[9px] text-[var(--color-muted)] font-mono block mt-1">Awaiting data</span>
          </div>

          <div className="p-3 bg-[var(--color-bg)] border border-[var(--color-border)] rounded">
            <span className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider block">LTV / CAC</span>
            <span className="block font-mono text-xl text-[var(--color-text)] font-bold mt-1.5">—</span>
            <span className="text-[9px] text-[var(--color-muted)] font-mono block mt-1">Awaiting data</span>
          </div>

          <div className="p-3 bg-[var(--color-bg)] border border-[var(--color-border)] rounded">
            <span className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider block">ARPU</span>
            <span className="block font-mono text-xl text-[var(--color-text)] font-bold mt-1.5">—</span>
            <span className="text-[9px] text-[var(--color-muted)] font-mono block mt-1">Awaiting data</span>
          </div>

          <div className="p-3 bg-[var(--color-bg)] border border-[var(--color-border)] rounded col-span-2 lg:col-span-1">
            <span className="text-[10px] font-mono text-[var(--color-muted)] uppercase tracking-wider block">Churn Rate</span>
            <span className="block font-mono text-xl text-[var(--color-text)] font-bold mt-1.5">—</span>
            <span className="text-[9px] text-[var(--color-muted)] font-mono block mt-1">Awaiting data</span>
          </div>
        </div>
      </div>

    </div>
  );
}
