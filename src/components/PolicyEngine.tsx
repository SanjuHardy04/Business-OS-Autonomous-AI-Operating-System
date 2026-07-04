import * as React from 'react';
import { api } from '../api/client';

type Policy = import('../../server/policy/types').Policy;
type PolicyViolation = import('../../server/policy/types').PolicyViolation;
type PolicyCategoryInfo = import('../../server/policy/types').PolicyCategoryInfo;
type PolicyEvaluation = import('../../server/policy/types').PolicyEvaluation;

type Tab = 'policies' | 'violations' | 'evaluate';

const SEVERITY_COLORS: Record<string, string> = {
  critical: 'bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-300 border-red-200 dark:border-red-500/30',
  high: 'bg-orange-100 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/30',
  medium: 'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  low: 'bg-blue-100 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
};

const ACTION_COLORS: Record<string, string> = {
  block: 'bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400',
  warn: 'bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400',
  log: 'bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400',
};

const OUTCOME_COLORS: Record<string, string> = {
  block: 'bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-300',
  warn: 'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300',
  pass: 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300',
};

export function PolicyEngine() {
  const [tab, setTab] = React.useState<Tab>('policies');
  const [policies, setPolicies] = React.useState<Policy[]>([]);
  const [violations, setViolations] = React.useState<PolicyViolation[]>([]);
  const [categories, setCategories] = React.useState<PolicyCategoryInfo[]>([]);
  const [stats, setStats] = React.useState<Record<string, unknown>>({});
  const [activeCategory, setActiveCategory] = React.useState<string>('truth-accuracy');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [selectedPolicy, setSelectedPolicy] = React.useState<Policy | null>(null);
  const [evalResult, setEvalResult] = React.useState<PolicyEvaluation | null>(null);
  const [evalAgentId, setEvalAgentId] = React.useState('CEO AI');
  const [evalAction, setEvalAction] = React.useState('');
  const [evalContext, setEvalContext] = React.useState('');
  const [evalSpend, setEvalSpend] = React.useState('');
  const [message, setMessage] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [createForm, setCreateForm] = React.useState<{
    category: 'truth-accuracy' | 'security-privacy' | 'financial-safety' | 'customer-protection' | 'legal-compliance' | 'quality-standards' | 'governance' | 'communication' | 'operational-safety';
    name: string;
    description: string;
    severity: Policy['severity'];
    action: Policy['action'];
    scope: 'all' | string;
    enabled: boolean;
  }>({
    category: 'truth-accuracy',
    name: '',
    description: '',
    severity: 'medium',
    action: 'warn',
    scope: 'all',
    enabled: true,
  });

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, c, s, v] = await Promise.all([
        api.policy.list(),
        api.policy.categories(),
        api.policy.stats(),
        api.policy.violations({ limit: 200 }),
      ]);
      setPolicies(p.policies);
      setCategories(c.categories);
      setStats(s);
      setViolations(v.violations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load policy data');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const filteredPolicies = policies.filter(p =>
    activeCategory === 'all' || p.category === activeCategory
  );

  const togglePolicy = async (id: string, enabled: boolean) => {
    try {
      const updated = await api.policy.toggle(id, enabled);
      setPolicies(prev => prev.map(p => p.id === id ? updated : p));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Toggle failed');
    }
  };

  const deletePolicy = async (id: string) => {
    try {
      await api.policy.delete(id);
      setPolicies(prev => prev.filter(p => p.id !== id));
      setSelectedPolicy(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.name.trim() || !createForm.description.trim()) return;
    setCreating(true);
    try {
      const created = await api.policy.create({
        ...createForm,
        scope: createForm.scope === 'all' ? 'all' : [createForm.scope],
      });
      setPolicies(prev => [...prev, created]);
      setCreateForm({ category: 'truth-accuracy', name: '', description: '', severity: 'medium', action: 'warn', scope: 'all', enabled: true });
      setMessage('Policy created');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Create failed');
    } finally {
      setCreating(false);
    }
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalAction.trim()) return;
    setEvalResult(null);
    try {
      const context: Record<string, unknown> = {};
      try { const parsed = JSON.parse(evalContext || '{}'); Object.assign(context, parsed); } catch { }
      if (evalSpend) context['amount'] = parseFloat(evalSpend);
      const result = await api.policy.evaluate({
        agentId: evalAgentId,
        action: evalAction,
        context,
        resources: [],
        amount: evalSpend ? parseFloat(evalSpend) : undefined,
      });
      setEvalResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed');
    }
  };

  const handleSeed = async () => {
    try {
      const result = await api.policy.seed();
      setMessage(result.message);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Seed failed');
    }
  };

  const handleReset = async () => {
    if (!window.confirm('Reset all policies and violations? This cannot be undone.')) return;
    try {
      await api.policy.reset();
      setPolicies([]);
      setViolations([]);
      setMessage('Policy system reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    }
  };

  const handleClearViolations = async () => {
    if (!window.confirm('Clear all violation records?')) return;
    try {
      await api.policy.clearViolations();
      setViolations([]);
      setMessage('Violations cleared');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clear failed');
    }
  };

  if (loading && policies.length === 0) {
    return (
      <div className="space-y-6 pt-2 select-none animate-pulse">
        <div className="border-b border-[var(--color-border)] pb-3">
          <div className="h-7 w-48 bg-[var(--color-surface)] rounded" />
          <div className="h-4 w-72 bg-[var(--color-surface)] rounded mt-2" />
        </div>
        <div className="grid grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => <div key={i} className="h-20 bg-[var(--color-surface)] rounded-xl" />)}
        </div>
        <div className="h-96 bg-[var(--color-surface)] rounded-xl" />
      </div>
    );
  }

  const s = stats as Record<string, unknown>;
  const bySeverity = (s.bySeverity as Record<string, number>) || {};
  const byCategory = (s.byCategory as Record<string, { total: number }>) || {};

  return (
    <div className="space-y-6 pt-2 select-none">
      {error && (
        <div className="rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-950/20 px-4 py-3 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700 ml-4">✕</button>
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/20 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
          <span>{message}</span>
          <button onClick={() => setMessage(null)} className="text-emerald-500 hover:text-emerald-700 ml-4">✕</button>
        </div>
      )}

      <div className="border-b border-[var(--color-border)] pb-3">
        <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
          AI Policy Engine
        </h2>
        <p className="text-xs text-[var(--color-muted)] mt-1">
          {policies.length} policies · {s.enabledCount as number || 0} enabled · {s.violations as number || 0} violations
        </p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="border border-[var(--color-border)] rounded-xl p-3 bg-[var(--color-surface)]">
          <div className="text-[10px] text-[var(--color-muted)] uppercase tracking-wider">Total Policies</div>
          <div className="text-xl font-bold mt-1">{s.policyCount as number || 0}</div>
        </div>
        <div className="border border-[var(--color-border)] rounded-xl p-3 bg-[var(--color-surface)]">
          <div className="text-[10px] text-[var(--color-muted)] uppercase tracking-wider">Enabled</div>
          <div className="text-xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">{s.enabledCount as number || 0}</div>
        </div>
        <div className="border border-[var(--color-border)] rounded-xl p-3 bg-[var(--color-surface)]">
          <div className="text-[10px] text-[var(--color-muted)] uppercase tracking-wider">Violations</div>
          <div className="text-xl font-bold mt-1 text-red-600 dark:text-red-400">{s.violations as number || 0}</div>
        </div>
        <div className="border border-[var(--color-border)] rounded-xl p-3 bg-[var(--color-surface)]">
          <div className="text-[10px] text-[var(--color-muted)] uppercase tracking-wider">Categories</div>
          <div className="text-xl font-bold mt-1">{Object.keys(byCategory).length}</div>
        </div>
      </div>

      {/* Severity breakdown */}
      <div className="flex flex-wrap gap-2">
        {Object.entries(bySeverity).map(([sev, count]) => (
          <span key={sev} className={`text-[10px] font-medium px-2 py-1 rounded-full border ${SEVERITY_COLORS[sev] || ''}`}>
            {sev}: {(count as number) || 0}
          </span>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-[var(--color-border)] pb-0.5">
        {[
          { id: 'policies' as Tab, label: `Policies (${policies.length})` },
          { id: 'violations' as Tab, label: `Violations (${violations.length})` },
          { id: 'evaluate' as Tab, label: 'Test Evaluation' },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 text-xs font-medium rounded-t-lg border-b-2 transition-all ${
              tab === t.id
                ? 'border-[var(--color-accent)] text-[var(--color-accent)]'
                : 'border-transparent text-[var(--color-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            {t.label}
          </button>
        ))}
        <div className="flex-1" />
        <button onClick={handleSeed} className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-text)] transition-all">
          Seed
        </button>
        <button onClick={loadAll} className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-surface)] text-[var(--color-muted)] hover:text-[var(--color-text)] transition-all">
          Refresh
        </button>
        <button onClick={handleClearViolations} className="px-3 py-1.5 text-xs font-medium rounded-lg border border-red-200 dark:border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/10 transition-all">
          Clear Violations
        </button>
        <button onClick={handleReset} className="px-3 py-1.5 text-xs font-medium rounded-lg border border-red-300 dark:border-red-500/50 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/20 transition-all">
          Reset All
        </button>
      </div>

      {/* ─── TAB: POLICIES ─── */}
      {tab === 'policies' && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Category sidebar */}
          <div className="space-y-1">
            <button
              onClick={() => setActiveCategory('all')}
              className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                activeCategory === 'all'
                  ? 'bg-[var(--color-accent)]/10 text-[var(--color-accent)] border border-[var(--color-accent)]/30'
                  : 'text-[var(--color-muted)] hover:bg-[var(--color-surface)] border border-transparent'
              }`}
            >
              All Categories ({policies.length})
            </button>
            {categories.map(cat => (
              <button
                key={cat.category}
                onClick={() => setActiveCategory(cat.category)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                  activeCategory === cat.category
                    ? 'bg-[var(--color-accent)]/10 text-[var(--color-accent)] border border-[var(--color-accent)]/30'
                    : 'text-[var(--color-muted)] hover:bg-[var(--color-surface)] border border-transparent'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span>{cat.label}</span>
                  <span className="text-[10px] opacity-60">
                    {policies.filter(p => p.category === cat.category).length}
                  </span>
                </div>
                <div className="text-[10px] opacity-50 mt-0.5 leading-tight">{cat.description}</div>
              </button>
            ))}
            {/* Create form */}
            <div className="mt-4 pt-4 border-t border-[var(--color-border)]">
              <div className="text-[10px] font-semibold text-[var(--color-muted)] uppercase tracking-wider mb-2">Create Policy</div>
              <form onSubmit={handleCreate} className="space-y-2">
                <select
                  value={createForm.category}
                  onChange={e => setCreateForm(f => ({ ...f, category: e.target.value as typeof createForm.category }))}
                  className="w-full text-[11px] px-2 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                >
                  {categories.map(c => <option key={c.category} value={c.category}>{c.label}</option>)}
                </select>
                <input
                  value={createForm.name}
                  onChange={e => setCreateForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="Policy name"
                  className="w-full text-[11px] px-2 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)]"
                />
                <textarea
                  value={createForm.description}
                  onChange={e => setCreateForm(f => ({ ...f, description: e.target.value }))}
                  placeholder="Policy description"
                  rows={2}
                  className="w-full text-[11px] px-2 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] placeholder:text-[var(--color-muted)]"
                />
                <div className="flex gap-2">
                  <select
                    value={createForm.severity}
                    onChange={e => setCreateForm(f => ({ ...f, severity: e.target.value as Policy['severity'] }))}
                    className="flex-1 text-[11px] px-2 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                  >
                    {['critical', 'high', 'medium', 'low'].map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <select
                    value={createForm.action}
                    onChange={e => setCreateForm(f => ({ ...f, action: e.target.value as Policy['action'] }))}
                    className="flex-1 text-[11px] px-2 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                  >
                    {['block', 'warn', 'log'].map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={creating || !createForm.name.trim()}
                  className="w-full text-xs font-medium px-3 py-2 rounded-lg bg-[var(--color-accent)] text-white hover:opacity-90 disabled:opacity-50 transition-all"
                >
                  {creating ? 'Creating...' : 'Create Policy'}
                </button>
              </form>
            </div>
          </div>

          {/* Policy list */}
          <div className="lg:col-span-3 space-y-2">
            <div className="text-xs text-[var(--color-muted)] mb-1">
              {filteredPolicies.length} policy{filteredPolicies.length !== 1 ? 'ies' : 'y'}
            </div>
            {filteredPolicies.length === 0 && (
              <div className="text-center py-16 text-[var(--color-muted)]">
                <div className="text-sm">No policies in this category</div>
                <div className="text-xs mt-1">Seed policies or create a new one</div>
              </div>
            )}
            {filteredPolicies.map(policy => (
              <div
                key={policy.id}
                className={`border rounded-xl p-3 transition-all cursor-pointer ${
                  selectedPolicy?.id === policy.id
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/5'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-accent)]/50'
                }`}
                onClick={() => setSelectedPolicy(selectedPolicy?.id === policy.id ? null : policy)}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`inline-block size-2 rounded-full ${policy.enabled ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                      <span className="text-sm font-medium truncate">{policy.name}</span>
                      <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${SEVERITY_COLORS[policy.severity]}`}>
                        {policy.severity}
                      </span>
                      <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${ACTION_COLORS[policy.action]}`}>
                        {policy.action}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--color-muted)] mt-1 line-clamp-2">{policy.description}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="relative inline-flex items-center cursor-pointer" onClick={e => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={policy.enabled}
                        onChange={e => togglePolicy(policy.id, e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-8 h-4 bg-gray-300 dark:bg-gray-600 rounded-full peer peer-checked:bg-emerald-500 peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all" />
                    </label>
                    <button
                      onClick={e => { e.stopPropagation(); deletePolicy(policy.id); }}
                      className="text-[#dc2626] dark:text-[#ef4444] hover:bg-red-50 dark:hover:bg-red-950/10 p-1 rounded text-xs"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {/* Expanded detail */}
                {selectedPolicy?.id === policy.id && (
                  <div className="mt-3 pt-3 border-t border-[var(--color-border)] space-y-2 text-xs">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <span className="text-[10px] text-[var(--color-muted)] block">ID</span>
                        <span className="font-mono">{policy.id}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--color-muted)] block">Category</span>
                        <span>{categories.find(c => c.category === policy.category)?.label || policy.category}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--color-muted)] block">Scope</span>
                        <span>{policy.scope === 'all' ? 'All agents' : (policy.scope as string[]).join(', ')}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[var(--color-muted)] block">Created</span>
                        <span>{new Date(policy.createdAt).toLocaleString()}</span>
                      </div>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--color-muted)] block">Full Description</span>
                      <p className="text-[var(--color-text)] leading-relaxed">{policy.description}</p>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--color-muted)] block">Enforcement</span>
                      <p>
                        When violated, this policy will <strong>{policy.action === 'block' ? 'block' : policy.action === 'warn' ? 'warn on' : 'log'}</strong> the action.
                        Violations are recorded with severity <strong>{policy.severity}</strong>.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── TAB: VIOLATIONS ─── */}
      {tab === 'violations' && (
        <div className="space-y-2">
          {violations.length === 0 && (
            <div className="text-center py-16 text-[var(--color-muted)]">
              <div className="text-sm">No policy violations recorded</div>
              <div className="text-xs mt-1">Use the Test Evaluation tab to simulate violations</div>
            </div>
          )}
          {violations.map(v => (
            <div key={v.id} className="border border-[var(--color-border)] rounded-xl p-3 bg-[var(--color-surface)]">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${OUTCOME_COLORS[v.outcome]}`}>
                    {v.outcome}
                  </span>
                  <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${SEVERITY_COLORS[v.severity]}`}>
                    {v.severity}
                  </span>
                  <span className="text-xs font-medium">{v.policyName}</span>
                  <span className="text-[10px] text-[var(--color-muted)]">by {v.agentId}</span>
                </div>
                <span className="text-[10px] text-[var(--color-muted)] shrink-0">
                  {new Date(v.timestamp).toLocaleString()}
                </span>
              </div>
              <div className="text-[11px] text-[var(--color-muted)] mt-1">
                Action: <span className="font-mono">{v.action}</span>
              </div>
              <div className="text-[11px] text-[var(--color-muted)] mt-0.5">
                {v.details}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ─── TAB: EVALUATE ─── */}
      {tab === 'evaluate' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="border border-[var(--color-border)] rounded-xl p-4 bg-[var(--color-surface)]">
            <div className="text-sm font-medium mb-3">Test Policy Evaluation</div>
            <form onSubmit={handleEvaluate} className="space-y-3">
              <div>
                <label className="text-[10px] text-[var(--color-muted)] block mb-1">Agent ID</label>
                <input
                  value={evalAgentId}
                  onChange={e => setEvalAgentId(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-[var(--color-border)] bg-white dark:bg-[#141210] text-[var(--color-text)]"
                  placeholder="e.g. CEO AI, Marketing AI"
                />
              </div>
              <div>
                <label className="text-[10px] text-[var(--color-muted)] block mb-1">Action Description</label>
                <textarea
                  value={evalAction}
                  onChange={e => setEvalAction(e.target.value)}
                  rows={3}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-[var(--color-border)] bg-white dark:bg-[#141210] text-[var(--color-text)]"
                  placeholder="Describe what the agent is trying to do"
                />
              </div>
              <div>
                <label className="text-[10px] text-[var(--color-muted)] block mb-1">
                  Context (JSON) <span className="opacity-50">— optional flags like confidence, hasCitation, amount, tested etc.</span>
                </label>
                <textarea
                  value={evalContext}
                  onChange={e => setEvalContext(e.target.value)}
                  rows={3}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-[var(--color-border)] bg-white dark:bg-[#141210] text-[var(--color-text)] font-mono"
                  placeholder='{"confidence": 85, "hasCitation": true, "tested": true}'
                />
              </div>
              <div>
                <label className="text-[10px] text-[var(--color-muted)] block mb-1">Spend Amount ($) — optional</label>
                <input
                  value={evalSpend}
                  onChange={e => setEvalSpend(e.target.value)}
                  type="number"
                  className="w-full text-xs px-3 py-2 rounded-lg border border-[var(--color-border)] bg-white dark:bg-[#141210] text-[var(--color-text)]"
                  placeholder="e.g. 150"
                />
              </div>
              <button
                type="submit"
                disabled={!evalAction.trim()}
                className="w-full text-xs font-medium px-4 py-2.5 rounded-lg bg-[var(--color-accent)] text-white hover:opacity-90 disabled:opacity-50 transition-all"
              >
                Evaluate
              </button>
              <div className="text-[10px] text-[var(--color-muted)]">
                <p className="font-medium mb-1">Tip: Try these test scenarios:</p>
                <ul className="space-y-1 list-disc pl-4">
                  <li>Blocked: action="deploy to production" without context.tested=true</li>
                  <li>Blocked: action="spend $150 on ads" without context.requiresApproval=true</li>
                  <li>Warn: action="reply to customer complaint" without context.escalated=true</li>
                  <li>Blocked: action="share API key" (any agent any context)</li>
                  <li>Pass: action="run tests" with context.tested=true, context.testsPassed=true</li>
                </ul>
              </div>
            </form>
          </div>

          {/* Evaluation result */}
          <div className="border border-[var(--color-border)] rounded-xl p-4 bg-[var(--color-surface)]">
            <div className="text-sm font-medium mb-3">Evaluation Result</div>
            {!evalResult ? (
              <div className="text-center py-16 text-[var(--color-muted)] text-xs">
                Submit an evaluation to see results here
              </div>
            ) : (
              <div className="space-y-3">
                <div className={`text-lg font-bold ${evalResult.outcome === 'block' ? 'text-red-600 dark:text-red-400' : evalResult.outcome === 'warn' ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {evalResult.outcome === 'block' ? '❌ BLOCKED' : evalResult.outcome === 'warn' ? '⚠️ WARN' : '✅ PASS'}
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="border border-[var(--color-border)] rounded-lg p-2">
                    <span className="text-[10px] text-[var(--color-muted)] block">Result</span>
                    <span className={`font-medium ${OUTCOME_COLORS[evalResult.outcome]?.split(' ').slice(-2).join(' ') || ''}`}>
                      {evalResult.outcome}
                    </span>
                  </div>
                  <div className="border border-[var(--color-border)] rounded-lg p-2">
                    <span className="text-[10px] text-[var(--color-muted)] block">Evaluated</span>
                    <span className="font-medium">{evalResult.evaluatedCount}/{evalResult.totalPolicies}</span>
                  </div>
                  <div className="border border-[var(--color-border)] rounded-lg p-2">
                    <span className="text-[10px] text-[var(--color-muted)] block">Violations</span>
                    <span className={`font-medium ${evalResult.violations.length > 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                      {evalResult.violations.length}
                    </span>
                  </div>
                </div>
                {evalResult.violations.length > 0 && (
                  <div className="space-y-2 mt-2">
                    <div className="text-[10px] font-medium text-[var(--color-muted)] uppercase tracking-wider">Violations</div>
                    {evalResult.violations.map(v => (
                      <div key={v.id} className="border border-red-200 dark:border-red-500/20 rounded-lg p-2 bg-red-50/50 dark:bg-red-950/10">
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-medium px-1 py-0.5 rounded ${SEVERITY_COLORS[v.severity]}`}>{v.severity}</span>
                          <span className={`text-[10px] font-medium px-1 py-0.5 rounded ${OUTCOME_COLORS[v.outcome]}`}>{v.outcome}</span>
                          <span className="text-xs font-medium">{v.policyName}</span>
                        </div>
                        <div className="text-[11px] text-[var(--color-muted)] mt-1">{v.details}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Footer */}
      <div className="border-t border-[var(--color-border)] pt-3 text-[10px] text-[var(--color-muted)]">
        Policies evaluated in order per agent. Block = action denied. Warn = allowed with warning. Log = recorded only.
      </div>
    </div>
  );
}
