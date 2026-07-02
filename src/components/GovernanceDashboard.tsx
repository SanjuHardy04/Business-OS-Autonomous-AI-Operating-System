import * as React from 'react';
import { Shield, ShieldCheck, ShieldX, DollarSign, Eye, FileText, RotateCcw, ChevronDown, ChevronRight } from 'lucide-react';
import { api } from '../api/client';

type Tab = 'matrix' | 'budgets' | 'audit';

export function GovernanceDashboard() {
  const [tab, setTab] = React.useState<Tab>('matrix');
  const [matrix, setMatrix] = React.useState<Record<string, Record<string, string>>>({});
  const [defaults, setDefaults] = React.useState<Record<string, Record<string, string>>>({});
  const [roles, setRoles] = React.useState<string[]>([]);
  const [actions, setActions] = React.useState<string[]>([]);
  const [budgets, setBudgets] = React.useState<Record<string, any>>({});
  const [auditEntries, setAuditEntries] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [message, setMessage] = React.useState('');
  const [expanded, setExpanded] = React.useState<string | null>(null);

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [matrixData, budgetsData, auditData] = await Promise.all([
        api.governance.matrix(),
        api.governance.budgets(),
        api.governance.audit(),
      ]);
      setMatrix(matrixData.matrix);
      setDefaults(matrixData.defaults);
      setRoles(matrixData.roles);
      setActions(matrixData.actions);
      setBudgets(budgetsData.budgets);
      setAuditEntries(auditData.entries);
    } catch {
      setMessage('Failed to load governance data');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const handleToggle = async (role: string, action: string, current: string | undefined) => {
    try {
      const level = current ? null : 'L3';
      await api.governance.setPermission(role, action, level);
      const matrixData = await api.governance.matrix();
      setMatrix(matrixData.matrix);
      setMessage(`Updated ${role} → ${action}`);
      setTimeout(() => setMessage(''), 2000);
    } catch {
      setMessage('Failed to update permission');
    }
  };

  const handleResetMatrix = async () => {
    await api.governance.resetMatrix();
    const data = await api.governance.matrix();
    setMatrix(data.matrix);
    setMessage('Matrix reset to defaults');
    setTimeout(() => setMessage(''), 2000);
  };

  const handleResetBudgets = async () => {
    await api.governance.resetBudgets();
    const data = await api.governance.budgets();
    setBudgets(data.budgets);
    setMessage('Budgets reset');
    setTimeout(() => setMessage(''), 2000);
  };

  const roleColors: Record<string, string> = {
    founder: 'text-amber-600 dark:text-amber-400',
    orchestrator: 'text-violet-600 dark:text-violet-400',
    'dept-head': 'text-blue-600 dark:text-blue-400',
    worker: 'text-emerald-600 dark:text-emerald-400',
    auditor: 'text-sky-600 dark:text-sky-400',
    guest: 'text-[#8a8075] dark:text-[#87807a]',
  };

  if (loading) {
    return <div className="py-24 text-center text-sm text-[#8a8075] dark:text-[#87807a]">Loading governance...</div>;
  }

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'matrix', label: 'Permission Matrix', icon: <Shield className="size-4" /> },
    { id: 'budgets', label: 'Budgets & Limits', icon: <DollarSign className="size-4" /> },
    { id: 'audit', label: 'Audit Log', icon: <Eye className="size-4" /> },
  ];

  return (
    <div className="space-y-6 pt-2 select-none">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e8e4de] dark:border-[#2a2724] pb-4">
        <div>
          <h2 className="text-xl font-semibold text-[#1c1917] dark:text-[#f0ece6] tracking-tight flex items-center gap-2">
            <ShieldCheck className="size-5 text-[#2b6f4c] dark:text-[#4ade80]" />
            AI Governance & Permissions
          </h2>
          <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mt-1">
            Roles, permissions, budgets, and audit — all AI actions are governed
          </p>
        </div>
        <button onClick={loadAll} className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
          <RotateCcw className="size-3" /> Refresh
        </button>
      </div>

      {message && (
        <div className="px-3 py-2 text-xs rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
          {message}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-[#e8e4de] dark:border-[#2a2724]">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-all ${
              tab === t.id
                ? 'border-emerald-500 dark:border-emerald-400 text-emerald-600 dark:text-emerald-400'
                : 'border-transparent text-[#57534e] dark:text-[#a8a09a] hover:text-[#1c1917] dark:hover:text-[#f0ece6]'
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* ─── MATRIX TAB ────────────────────────────────── */}
      {tab === 'matrix' && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs text-[#57534e] dark:text-[#a8a09a]">Click any cell to toggle permission on/off (default: L3). Founder is always L6.</p>
            <button onClick={handleResetMatrix} className="flex items-center gap-1 px-2 py-1 text-[10px] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-rose-50 dark:hover:bg-rose-950/20 hover:text-rose-600 dark:hover:text-rose-400 transition-all">
              Reset
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr>
                  <th className="text-left px-2 py-1.5 text-[#8a8075] dark:text-[#87807a] font-medium">Action</th>
                  {roles.filter(r => r !== 'founder').map(role => (
                    <th key={role} className={`px-2 py-1.5 font-medium text-center capitalize ${roleColors[role] || ''}`}>{role}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {actions.map(action => {
                  const category = action.split('.')[0];
                  return (
                    <React.Fragment key={action}>
                      <tr className="border-t border-[#e8e4de] dark:border-[#2a2724] hover:bg-[#f8f6f2]/50 dark:hover:bg-[#141210]/50">
                        <td className="px-2 py-1.5 text-[#1c1917] dark:text-[#f0ece6]">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] px-1 py-0.5 rounded bg-[#f1ede8] dark:bg-[#2a2724] text-[#8a8075] dark:text-[#87807a] font-mono">{category}</span>
                            {action.split('.')[1]}
                          </div>
                        </td>
                        {roles.filter(r => r !== 'founder').map(role => {
                          const current = matrix[role]?.[action];
                          const def = defaults[role]?.[action];
                          const enabled = !!current;
                          return (
                            <td key={role} className="text-center px-2 py-1">
                              <button
                                onClick={() => handleToggle(role, action, current)}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium border transition-all ${
                                  enabled
                                    ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-rose-50 dark:hover:bg-rose-950/20 hover:border-rose-200 dark:hover:border-rose-500/30 hover:text-rose-600 dark:hover:text-rose-400'
                                    : 'bg-[#f8f6f2] dark:bg-[#141210] border-[#e8e4de] dark:border-[#2a2724] text-[#8a8075] dark:text-[#87807a] hover:bg-emerald-50 dark:hover:bg-emerald-950/20 hover:border-emerald-200 dark:hover:border-emerald-500/30 hover:text-emerald-600 dark:hover:text-emerald-400'
                                }`}
                              >
                                {enabled ? current || 'L3' : '—'}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── BUDGETS TAB ────────────────────────────────── */}
      {tab === 'budgets' && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs text-[#57534e] dark:text-[#a8a09a]">Daily, per-action, and monthly spending limits per agent. Hard caps — cannot be exceeded.</p>
            <button onClick={handleResetBudgets} className="flex items-center gap-1 px-2 py-1 text-[10px] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-rose-50 dark:hover:bg-rose-950/20 hover:text-rose-600 dark:hover:text-rose-400 transition-all">
              Reset
            </button>
          </div>
          <div className="space-y-2">
            {Object.entries(budgets).map(([agentId, budget]) => (
              <div key={agentId} className="border border-[#e8e4de] dark:border-[#2a2724] rounded-xl bg-white dark:bg-[#1c1917] overflow-hidden">
                <button
                  onClick={() => setExpanded(expanded === agentId ? null : agentId)}
                  className="w-full flex items-center justify-between px-4 py-3 hover:bg-[#f8f6f2]/50 dark:hover:bg-[#141210]/50 transition-all"
                >
                  <div className="flex items-center gap-2">
                    {expanded === agentId ? <ChevronDown className="size-4 text-[#8a8075]" /> : <ChevronRight className="size-4 text-[#8a8075]" />}
                    <span className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">{budget.agentId}</span>
                  </div>
                  <div className="flex items-center gap-4 text-xs">
                    <span className="text-[#57534e] dark:text-[#a8a09a]">Day: <span className="text-emerald-600 dark:text-emerald-400 font-medium">${budget.spentToday}</span>/${budget.daily}</span>
                    <span className="text-[#57534e] dark:text-[#a8a09a]">Month: <span className="text-emerald-600 dark:text-emerald-400 font-medium">${budget.spentThisMonth}</span>/${budget.monthly}</span>
                  </div>
                </button>
                {expanded === agentId && (
                  <div className="border-t border-[#e8e4de] dark:border-[#2a2724] px-4 py-3 bg-[#f8f6f2]/50 dark:bg-[#141210]/50">
                    <div className="grid grid-cols-3 gap-4 text-xs">
                      <div>
                        <span className="text-[#8a8075] dark:text-[#87807a]">Daily Limit</span>
                        <p className="text-[#1c1917] dark:text-[#f0ece6] font-mono font-medium">${budget.daily}</p>
                      </div>
                      <div>
                        <span className="text-[#8a8075] dark:text-[#87807a]">Per-Action Limit</span>
                        <p className="text-[#1c1917] dark:text-[#f0ece6] font-mono font-medium">${budget.perAction}</p>
                      </div>
                      <div>
                        <span className="text-[#8a8075] dark:text-[#87807a]">Monthly Cap</span>
                        <p className="text-[#1c1917] dark:text-[#f0ece6] font-mono font-medium">${budget.monthly}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-[#e8e4de] dark:bg-[#2a2724] rounded-full overflow-hidden">
                        <div className="h-full bg-emerald-500 dark:bg-emerald-400 rounded-full" style={{ width: `${Math.min(100, (budget.spentToday / budget.daily) * 100)}%` }} />
                      </div>
                      <span className="text-[10px] text-[#57534e] dark:text-[#a8a09a]">{Math.round((budget.spentToday / budget.daily) * 100)}% used today</span>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── AUDIT TAB ──────────────────────────────────── */}
      {tab === 'audit' && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs text-[#57534e] dark:text-[#a8a09a]">Every permission check is logged. Append-only. Last 200 of {auditEntries.length} total.</p>
            <button onClick={loadAll} className="flex items-center gap-1 px-2 py-1 text-[10px] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
              <RotateCcw className="size-3" /> Refresh
            </button>
          </div>
          <div className="space-y-1">
            {auditEntries.length === 0 ? (
              <div className="text-center py-16 text-sm text-[#8a8075] dark:text-[#87807a]">No audit entries yet</div>
            ) : (
              auditEntries.slice(0, 200).map(entry => (
                <div key={entry.id} className="flex items-center gap-3 px-3 py-2 rounded-lg bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] text-xs">
                  {entry.result === 'allowed' ? (
                    <ShieldCheck className="size-3.5 text-emerald-500 flex-shrink-0" />
                  ) : entry.result === 'blocked' ? (
                    <ShieldX className="size-3.5 text-rose-500 flex-shrink-0" />
                  ) : (
                    <Shield className="size-3.5 text-amber-500 flex-shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <span className="text-[#1c1917] dark:text-[#f0ece6] font-medium">{entry.agentName}</span>
                    <span className="text-[#57534e] dark:text-[#a8a09a]"> {entry.action} </span>
                    <span className="text-[#8a8075] dark:text-[#87807a]">on {entry.resource}</span>
                    <span className={`ml-1.5 text-[10px] px-1 py-0.5 rounded font-medium ${
                      entry.result === 'allowed' ? 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300' :
                      entry.result === 'blocked' ? 'bg-rose-100 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300' :
                      'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
                    }`}>{entry.result}</span>
                  </div>
                  <span className="text-[10px] text-[#8a8075] dark:text-[#87807a] flex-shrink-0">
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
