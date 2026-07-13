import * as React from 'react';
import { BookOpen, Shield, CheckCircle, XCircle, RotateCcw, Play, Plus, RefreshCw, FileText, Download, Upload, AlertTriangle, ChevronDown, ChevronRight, BarChart3, Layers } from 'lucide-react';
import { api } from '../api/client';

type Tab = 'overview' | 'registry' | 'compiled';

const scoreColor = (score: number): string => {
  if (score >= 8) return 'text-emerald-600 dark:text-emerald-400';
  if (score >= 6) return 'text-amber-600 dark:text-amber-400';
  if (score >= 4) return 'text-orange-600 dark:text-orange-400';
  return 'text-rose-600 dark:text-rose-400';
};

const scoreBg = (score: number): string => {
  if (score >= 8) return 'bg-emerald-100 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-500/30';
  if (score >= 6) return 'bg-amber-100 dark:bg-amber-950/30 border-amber-200 dark:border-amber-500/30';
  if (score >= 4) return 'bg-orange-100 dark:bg-orange-950/30 border-orange-200 dark:border-orange-500/30';
  return 'bg-rose-100 dark:bg-rose-950/30 border-rose-200 dark:border-rose-500/30';
};

export function DepartmentInstructions() {
  const [tab, setTab] = React.useState<Tab>('overview');
  const [health, setHealth] = React.useState<any>(null);
  const [config, setConfig] = React.useState<any>(null);
  const [departments, setDepartments] = React.useState<string[]>([]);
  const [registry, setRegistry] = React.useState<any[]>([]);
  const [instructions, setInstructions] = React.useState<Map<string, any>>(new Map());
  const [stats, setStats] = React.useState<any>(null);
  const [compiledAll, setCompiledAll] = React.useState<string>('');
  const [loading, setLoading] = React.useState(true);
  const [message, setMessage] = React.useState('');
  const [expandedDept, setExpandedDept] = React.useState<string | null>(null);
  const [selectedDept, setSelectedDept] = React.useState<string>('');

  const loadAll = React.useCallback(async () => {
    setLoading(true);
    try {
      const [h, c, d, r, s] = await Promise.all([
        api.deptInstructions.health(),
        api.deptInstructions.config(),
        api.deptInstructions.departments(),
        api.deptInstructions.registry(),
        api.deptInstructions.stats(),
      ]);
      setHealth(h);
      setConfig(c);
      setDepartments(d.departments);
      setRegistry(r.registry);
      setStats(s.stats);

      const instMap = new Map<string, any>();
      const results = await Promise.all(
        d.departments.map((dept: string) =>
          api.deptInstructions.get(dept).catch(() => null)
        )
      );
      for (let i = 0; i < d.departments.length; i++) {
        const res = results[i];
        if (res && res.ok) instMap.set(d.departments[i], res.instruction);
      }
      setInstructions(instMap);
    } catch {
      setMessage('Failed to load data');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const showMsg = (msg: string) => { setMessage(msg); setTimeout(() => setMessage(''), 3000); };

  const handleCreate = async (dept: string) => {
    try {
      const res = await api.deptInstructions.create({ department: dept, sections: {} });
      if (res.ok) {
        showMsg(`Created instructions for ${dept}`);
        await loadAll();
      }
    } catch { showMsg('Failed to create'); }
  };

  const handleSeed = async (dept: string) => {
    try {
      const res = await api.deptInstructions.seedDept(dept);
      if (res.ok) {
        showMsg(`Seeded ${dept}`);
        await loadAll();
      }
    } catch { showMsg('Failed to seed'); }
  };

  const handleSeedAll = async () => {
    try {
      const res = await api.deptInstructions.seedAll();
      showMsg(`Seeded ${res.results.success} departments (${res.results.failed} skipped)`);
      await loadAll();
    } catch { showMsg('Failed to seed all'); }
  };

  const handleDeploy = async (dept: string) => {
    try {
      const res = await api.deptInstructions.deploy(dept);
      if (res.ok) {
        showMsg(`Deployed ${dept}`);
        await loadAll();
      }
    } catch (e: any) {
      showMsg(e.message || 'Deploy failed');
    }
  };

  const handleRollback = async (dept: string) => {
    try {
      const res = await api.deptInstructions.rollback(dept);
      if (res.ok) {
        showMsg(`Rolled back ${dept}`);
        await loadAll();
      }
    } catch { showMsg('Rollback failed'); }
  };

  const handleTest = async (dept: string) => {
    try {
      const res = await api.deptInstructions.test(dept, 5);
      showMsg(`Test: ${res.run.passed}/${res.run.total} passed`);
      await loadAll();
    } catch { showMsg('Test failed'); }
  };

  const handleLoadCompiled = async () => {
    try {
      const res = await api.deptInstructions.compiledAll();
      setCompiledAll(res.xml);
    } catch { showMsg('Failed to load compiled instructions'); }
  };

  if (loading && !health) {
    return <div className="py-24 text-center text-sm text-[#8a8075] dark:text-[#87807a]">Loading AI Instructions...</div>;
  }

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <BarChart3 className="size-4" /> },
    { id: 'registry', label: 'Registry', icon: <Layers className="size-4" /> },
    { id: 'compiled', label: 'Compiled XML', icon: <FileText className="size-4" /> },
  ];

  return (
    <div className="space-y-6 pt-2 select-none">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e8e4de] dark:border-[#2a2724] pb-4">
        <div>
          <h2 className="text-xl font-semibold text-[#1c1917] dark:text-[#f0ece6] tracking-tight flex items-center gap-2">
            <BookOpen className="size-5 text-[#2b6f4c] dark:text-[#4ade80]" />
            AI Department Instructions
          </h2>
          <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mt-1">
            Employee handbooks for every AI department — 18 sections, guardrails, test harness, and versioned deployment
          </p>
        </div>
        <div className="flex items-center gap-2">
          {stats && (
            <span className="text-xs text-[#57534e] dark:text-[#a8a09a] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-1.5">
              Avg Score: <span className={scoreColor(stats.avgScore)}>{stats.avgScore}</span>
            </span>
          )}
          <button onClick={loadAll} className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
            <RotateCcw className="size-3" /> Refresh
          </button>
        </div>
      </div>

      {message && (
        <div className="px-3 py-2 text-xs rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
          {message}
        </div>
      )}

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

      {tab === 'overview' && (
        <div>
          {stats && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
              <div className="border border-[#e8e4de] dark:border-[#2a2724] rounded-xl bg-white dark:bg-[#1c1917] px-4 py-3">
                <div className="text-[10px] text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">Total</div>
                <div className="text-lg font-semibold text-[#1c1917] dark:text-[#f0ece6] mt-1">{stats.total}</div>
              </div>
              <div className="border border-[#e8e4de] dark:border-[#2a2724] rounded-xl bg-white dark:bg-[#1c1917] px-4 py-3">
                <div className="text-[10px] text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">Deployed</div>
                <div className="text-lg font-semibold text-emerald-600 dark:text-emerald-400 mt-1">{stats.deployed}</div>
              </div>
              <div className="border border-[#e8e4de] dark:border-[#2a2724] rounded-xl bg-white dark:bg-[#1c1917] px-4 py-3">
                <div className="text-[10px] text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">Pending</div>
                <div className="text-lg font-semibold text-amber-600 dark:text-amber-400 mt-1">{stats.pending}</div>
              </div>
              <div className="border border-[#e8e4de] dark:border-[#2a2724] rounded-xl bg-white dark:bg-[#1c1917] px-4 py-3">
                <div className="text-[10px] text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">Deployable</div>
                <div className="text-lg font-semibold text-[#2b6f4c] dark:text-[#4ade80] mt-1">{stats.deployable}</div>
              </div>
              <div className="border border-[#e8e4de] dark:border-[#2a2724] rounded-xl bg-white dark:bg-[#1c1917] px-4 py-3">
                <div className="text-[10px] text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">Avg Score</div>
                <div className={`text-lg font-semibold mt-1 ${scoreColor(stats.avgScore)}`}>{stats.avgScore}</div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between mb-3">
            <p className="text-xs text-[#57534e] dark:text-[#a8a09a]">{departments.length} AI departments. Click to expand and manage instructions.</p>
            <button onClick={handleSeedAll} className="flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#2b6f4c]/30 dark:border-[#4ade80]/30 rounded-lg text-[#2b6f4c] dark:text-[#4ade80] hover:bg-[#2b6f4c]/5 dark:hover:bg-[#4ade80]/5 transition-all">
              <Upload className="size-3" /> Seed All
            </button>
          </div>

          <div className="space-y-1">
            {departments.map(dept => {
              const inst = instructions.get(dept);
              const hasInst = !!inst;
              const score = inst?.qualityScore ?? 0;
              const isDeployed = !!inst?.deployedAt;
              const isExpanded = expandedDept === dept;

              return (
                <div key={dept} className="border border-[#e8e4de] dark:border-[#2a2724] rounded-xl bg-white dark:bg-[#1c1917] overflow-hidden">
                  <button
                    onClick={() => setExpandedDept(isExpanded ? null : dept)}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-[#f8f6f2]/50 dark:hover:bg-[#141210]/50 transition-all"
                  >
                    <div className="flex items-center gap-3">
                      {isExpanded ? <ChevronDown className="size-4 text-[#8a8075]" /> : <ChevronRight className="size-4 text-[#8a8075]" />}
                      <span className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6] capitalize">{dept}</span>
                      {hasInst && (
                        <>
                          <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${scoreBg(score)}`}>
                            Score: {score.toFixed(1)}
                          </span>
                          {isDeployed ? (
                            <span className="flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400">
                              <CheckCircle className="size-3" /> Deployed
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400">
                              <AlertTriangle className="size-3" /> Pending
                            </span>
                          )}
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs">
                      {hasInst && inst?.version && (
                        <span className="text-[10px] text-[#8a8075] dark:text-[#87807a] mr-2">{inst.version}</span>
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-[#e8e4de] dark:border-[#2a2724] px-4 py-3 bg-[#f8f6f2]/50 dark:bg-[#141210]/50 space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div>
                          <span className="text-[#8a8075] dark:text-[#87807a]">Quality Score</span>
                          <p className={`font-semibold font-mono mt-0.5 ${hasInst ? scoreColor(score) : 'text-[#8a8075]'}`}>
                            {hasInst ? score.toFixed(2) : '—'}
                          </p>
                        </div>
                        <div>
                          <span className="text-[#8a8075] dark:text-[#87807a]">Guardrails</span>
                          <p className="text-[#1c1917] dark:text-[#f0ece6] font-semibold font-mono mt-0.5">
                            {hasInst ? `${inst.guardrails.length}/12` : '—'}
                          </p>
                        </div>
                        <div>
                          <span className="text-[#8a8075] dark:text-[#87807a]">Test Results</span>
                          <p className="text-[#1c1917] dark:text-[#f0ece6] font-semibold font-mono mt-0.5">
                            {hasInst && inst.testResults?.total > 0
                              ? `${inst.testResults.passed}/${inst.testResults.total}`
                              : 'No tests'}
                          </p>
                        </div>
                        <div>
                          <span className="text-[#8a8075] dark:text-[#87807a]">Token Budget</span>
                          <p className="text-[#1c1917] dark:text-[#f0ece6] font-semibold font-mono mt-0.5">
                            {hasInst ? `${inst.tokenBudget}` : '—'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {!hasInst && (
                          <>
                            <button onClick={() => handleCreate(dept)} className="flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
                              <Plus className="size-3" /> Create
                            </button>
                            <button onClick={() => handleSeed(dept)} className="flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#2b6f4c]/30 dark:border-[#4ade80]/30 rounded-lg text-[#2b6f4c] dark:text-[#4ade80] hover:bg-[#2b6f4c]/5 dark:hover:bg-[#4ade80]/5 transition-all">
                              <Download className="size-3" /> Seed Template
                            </button>
                          </>
                        )}
                        {hasInst && !isDeployed && (
                          <button onClick={() => handleDeploy(dept)} className="flex items-center gap-1 px-2.5 py-1.5 text-xs border border-emerald-200 dark:border-emerald-500/30 rounded-lg text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 transition-all">
                            <Play className="size-3" /> Deploy
                          </button>
                        )}
                        {hasInst && inst?.previousVersion && (
                          <button onClick={() => handleRollback(dept)} className="flex items-center gap-1 px-2.5 py-1.5 text-xs border border-amber-200 dark:border-amber-500/30 rounded-lg text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/20 transition-all">
                            <RotateCcw className="size-3" /> Rollback
                          </button>
                        )}
                        {hasInst && (
                          <>
                            <button onClick={() => handleTest(dept)} className="flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
                              <RefreshCw className="size-3" /> Run Tests
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'registry' && (
        <div>
          <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mb-3">
            Real-time registry snapshot — {registry.length} departments tracked.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#e8e4de] dark:border-[#2a2724]">
                  <th className="text-left px-3 py-2 text-[#8a8075] dark:text-[#87807a] font-medium">Department</th>
                  <th className="text-left px-3 py-2 text-[#8a8075] dark:text-[#87807a] font-medium">Version</th>
                  <th className="text-left px-3 py-2 text-[#8a8075] dark:text-[#87807a] font-medium">Score</th>
                  <th className="text-left px-3 py-2 text-[#8a8075] dark:text-[#87807a] font-medium">Guardrails</th>
                  <th className="text-left px-3 py-2 text-[#8a8075] dark:text-[#87807a] font-medium">Test Pass</th>
                  <th className="text-left px-3 py-2 text-[#8a8075] dark:text-[#87807a] font-medium">Tokens</th>
                  <th className="text-left px-3 py-2 text-[#8a8075] dark:text-[#87807a] font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {registry.map((entry: any) => (
                  <tr key={entry.department} className="border-b border-[#e8e4de] dark:border-[#2a2724] hover:bg-[#f8f6f2]/50 dark:hover:bg-[#141210]/50">
                    <td className="px-3 py-2 text-[#1c1917] dark:text-[#f0ece6] font-medium capitalize">{entry.department}</td>
                    <td className="px-3 py-2 text-[#57534e] dark:text-[#a8a09a] font-mono">{entry.currentVersion}</td>
                    <td className="px-3 py-2">
                      <span className={`text-xs font-medium ${scoreColor(entry.qualityScore)}`}>{entry.qualityScore.toFixed(1)}</span>
                    </td>
                    <td className="px-3 py-2 text-[#57534e] dark:text-[#a8a09a]">{entry.guardrailsActive}/{entry.guardrailsTotal}</td>
                    <td className="px-3 py-2 text-[#57534e] dark:text-[#a8a09a]">{entry.testPassRate}%</td>
                    <td className="px-3 py-2 text-[#57534e] dark:text-[#a8a09a] font-mono">{entry.tokensUsed}</td>
                    <td className="px-3 py-2">
                      {entry.deployedAt ? (
                        <span className="flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400">
                          <CheckCircle className="size-3" /> Active
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400">
                          <XCircle className="size-3" /> Draft
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {registry.length === 0 && (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-sm text-[#8a8075] dark:text-[#87807a]">
                      No registry entries — seed or create instructions first
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'compiled' && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs text-[#57534e] dark:text-[#a8a09a]">
              All department instructions compiled into a single XML prompt context.
            </p>
            <button onClick={handleLoadCompiled} className="flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
              <FileText className="size-3" /> Load Compiled
            </button>
          </div>
          {compiledAll ? (
            <pre className="text-xs font-mono bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl p-4 overflow-x-auto max-h-[70vh] text-[#57534e] dark:text-[#a8a09a] whitespace-pre-wrap">
              {compiledAll}
            </pre>
          ) : (
            <div className="text-center py-16 text-sm text-[#8a8075] dark:text-[#87807a]">
              Click "Load Compiled" to generate the full XML prompt context
            </div>
          )}
        </div>
      )}
    </div>
  );
}
