import * as React from 'react';
import {
  Brain, Activity, Database, Search, AlertTriangle, CheckCircle2, XCircle,
  RefreshCw, FileText, BarChart3, Clock, Shield, Upload, Zap,
  Loader2, ChevronDown, ChevronUp, BookOpen, Archive,
} from 'lucide-react';
import { api } from '../api/client';

type ViewMode = 'dashboard' | 'episodes' | 'facts' | 'write';

interface HealthData {
  status: string; issues: string[];
  working: { entries: number; oldest: string | null; sizeBytes: number };
  episodic: { entries: number; sizeBytes: number; oldest: string | null };
  semantic: { facts: number; conflicts: number };
  consolidationStatus: string;
  writesLastMinute: number;
}

export function MemorySystem() {
  const [mode, setMode] = React.useState<ViewMode>('dashboard');
  const [health, setHealth] = React.useState<HealthData | null>(null);
  const [stats, setStats] = React.useState<Record<string, unknown>>({});
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [episodes, setEpisodes] = React.useState<any[]>([]);
  const [facts, setFacts] = React.useState<any[]>([]);
  const [agentId, setAgentId] = React.useState('');
  const [queryStr, setQueryStr] = React.useState('');
  const [queryResults, setQueryResults] = React.useState<any>(null);
  const [writeForm, setWriteForm] = React.useState({
    agentId: '', department: 'exec', trigger: '', action: '', outcome: 'success',
    outcomeDescription: '', customerId: '', taskId: '', trustLevel: 'L3',
  });
  const [writeResult, setWriteResult] = React.useState<any>(null);
  const [consolidating, setConsolidating] = React.useState(false);
  const [consolidationResult, setConsolidationResult] = React.useState<any>(null);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      setError(null);
      const [h, s] = await Promise.all([
        api.memory.health(),
        api.memory.stats(),
      ]);
      setHealth(h);
      setStats(s);
    } catch (e: any) {
      setError(e?.message || 'Failed to load memory data');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { loadData(); }, [loadData]);

  const handleSearch = async () => {
    if (!agentId || !queryStr) return;
    try {
      setError(null);
      const res = await api.memory.query({ agentId, query: queryStr });
      setQueryResults(res);
    } catch (e: any) {
      setError(e?.message || 'Search failed');
    }
  };

  const handleWrite = async () => {
    try {
      setError(null);
      setWriteResult(null);
      const res = await api.memory.write(writeForm as any);
      setWriteResult(res);
    } catch (e: any) {
      setError(e?.message || 'Write failed');
    }
  };

  const handleConsolidate = async () => {
    setConsolidating(true);
    try {
      setError(null);
      const res = await api.memory.consolidate();
      setConsolidationResult(res);
      await loadData();
    } catch (e: any) {
      setError(e?.message || 'Consolidation failed');
    } finally {
      setConsolidating(false);
    }
  };

  const loadEpisodes = async (id: string) => {
    try {
      setError(null);
      const res = await api.memory.episodes(id, 20);
      setEpisodes(res.episodes);
    } catch (e: any) {
      setError(e?.message || 'Failed to load episodes');
    }
  };

  const loadFacts = async (q?: string) => {
    try {
      setError(null);
      const res = await api.memory.searchFacts(q || '', undefined, 50);
      setFacts(res.facts);
    } catch (e: any) {
      setError(e?.message || 'Failed to load facts');
    }
  };

  if (loading && !health) {
    return (
      <div className="flex items-center justify-center h-64 text-[var(--color-muted)] font-mono text-sm">
        <Loader2 className="size-5 mr-2 animate-spin" /> Loading Memory System...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Brain className="size-5 text-[#2b6f4c] dark:text-[#4ade80]" />
          <span className="text-sm font-semibold text-[#1c1917] dark:text-[#f0ece6]">AI Memory & Context System</span>
          {health && (
            <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
              health.status === 'ok' ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' :
              health.status === 'degraded' ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' :
              'bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300'
            }`}>{health.status}</span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => setMode('dashboard')} className={`text-xs px-2.5 py-1.5 rounded-lg font-medium ${mode === 'dashboard' ? 'bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-black' : 'text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210]'}`}>
            <Activity className="size-3.5 inline mr-1" /> Dashboard
          </button>
          <button onClick={() => setMode('write')} className={`text-xs px-2.5 py-1.5 rounded-lg font-medium ${mode === 'write' ? 'bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-black' : 'text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210]'}`}>
            <Upload className="size-3.5 inline mr-1" /> Write
          </button>
          <button onClick={() => { setMode('episodes'); loadEpisodes(''); }} className={`text-xs px-2.5 py-1.5 rounded-lg font-medium ${mode === 'episodes' ? 'bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-black' : 'text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210]'}`}>
            <FileText className="size-3.5 inline mr-1" /> Episodes
          </button>
          <button onClick={() => { setMode('facts'); loadFacts(); }} className={`text-xs px-2.5 py-1.5 rounded-lg font-medium ${mode === 'facts' ? 'bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-black' : 'text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210]'}`}>
            <BookOpen className="size-3.5 inline mr-1" /> Facts
          </button>
          <button onClick={loadData} className="text-xs px-2.5 py-1.5 rounded-lg font-medium text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210]">
            <RefreshCw className="size-3.5" />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/20 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
          {error}
          <button onClick={() => setError(null)} className="ml-2 underline">Dismiss</button>
        </div>
      )}

      {mode === 'dashboard' && health && (
        <div className="space-y-4">
          {/* Health Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
              <div className="flex items-center gap-2 mb-2">
                <Database className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
                <span className="text-xs font-semibold text-[#1c1917] dark:text-[#f0ece6]">Working Memory</span>
              </div>
              <div className="text-2xl font-bold text-[#1c1917] dark:text-[#f0ece6]">{health.working.entries}</div>
              <div className="text-[10px] text-[#8a8075] dark:text-[#87807a] mt-1">
                Sessions · {formatBytes(health.working.sizeBytes)}
              </div>
            </div>
            <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
              <div className="flex items-center gap-2 mb-2">
                <Archive className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
                <span className="text-xs font-semibold text-[#1c1917] dark:text-[#f0ece6]">Episodic Memory</span>
              </div>
              <div className="text-2xl font-bold text-[#1c1917] dark:text-[#f0ece6]">{health.episodic.entries}</div>
              <div className="text-[10px] text-[#8a8075] dark:text-[#87807a] mt-1">
                Episodes · {formatBytes(health.episodic.sizeBytes)}
              </div>
            </div>
            <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
              <div className="flex items-center gap-2 mb-2">
                <Brain className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
                <span className="text-xs font-semibold text-[#1c1917] dark:text-[#f0ece6]">Semantic Memory</span>
              </div>
              <div className="text-2xl font-bold text-[#1c1917] dark:text-[#f0ece6]">{health.semantic.facts}</div>
              <div className="text-[10px] text-[#8a8075] dark:text-[#87807a] mt-1">
                Facts · {health.semantic.conflicts > 0 && <span className="text-amber-600 dark:text-amber-400">{health.semantic.conflicts} contested</span>}
              </div>
            </div>
          </div>

          {/* Issues */}
          {health.issues.length > 0 && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-500/20 bg-amber-50/60 dark:bg-amber-950/10 px-4 py-3">
              <div className="flex items-center gap-1.5 mb-2">
                <AlertTriangle className="size-3.5 text-amber-600 dark:text-amber-400" />
                <span className="text-xs font-semibold text-amber-800 dark:text-amber-200">Active Issues</span>
              </div>
              {health.issues.map((issue, i) => (
                <div key={i} className="text-xs text-amber-700 dark:text-amber-300 font-mono">{issue}</div>
              ))}
            </div>
          )}

          {/* Search */}
          <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
            <div className="flex items-center gap-2 mb-3">
              <Search className="size-4 text-[#57534e] dark:text-[#a8a09a]" />
              <span className="text-xs font-semibold text-[#1c1917] dark:text-[#f0ece6]">Query Memory</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={agentId}
                onChange={e => setAgentId(e.target.value)}
                placeholder="Agent ID (e.g., exec-ceo-ai)"
                className="flex-1 min-w-0 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder-[#8a8075] dark:placeholder-[#87807a] focus:outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]"
              />
              <input
                type="text"
                value={queryStr}
                onChange={e => setQueryStr(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSearch()}
                placeholder="Search query..."
                className="flex-1 min-w-0 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder-[#8a8075] dark:placeholder-[#87807a] focus:outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]"
              />
              <button onClick={handleSearch} className="px-3 py-1.5 bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-black text-xs font-medium rounded-lg hover:bg-[#1f5a3d] dark:hover:bg-[#3bc870]">
                <Search className="size-3.5" />
              </button>
            </div>
            {queryResults && (
              <div className="mt-3 space-y-2">
                <div className="text-[10px] text-[#8a8075] dark:text-[#87807a] font-mono">
                  {queryResults.total} results · {queryResults.latency != null ? `${queryResults.latency.toFixed(0)}ms` : 'N/A'}
                </div>
                {queryResults.working.count > 0 && (
                  <div>
                    <div className="text-[10px] font-semibold text-[#57534e] dark:text-[#a8a09a] mb-1">Working Memory ({queryResults.working.count})</div>
                    {queryResults.working.entries.slice(0, 3).map((r: any, i: number) => (
                      <div key={i} className="text-xs text-[#1c1917] dark:text-[#f0ece6] bg-[#f8f6f2] dark:bg-[#141210] px-2.5 py-1.5 rounded mb-1">{r.turns?.slice(0, 2).map((t: any) => t.content).join(' → ')}</div>
                    ))}
                  </div>
                )}
                {queryResults.episodic.count > 0 && (
                  <div>
                    <div className="text-[10px] font-semibold text-[#57534e] dark:text-[#a8a09a] mb-1">Episodic Memory ({queryResults.episodic.count})</div>
                    {queryResults.episodic.entries.slice(0, 5).map((r: any, i: number) => (
                      <div key={i} className="flex items-center gap-2 text-xs text-[#1c1917] dark:text-[#f0ece6] bg-[#f8f6f2] dark:bg-[#141210] px-2.5 py-1.5 rounded mb-1">
                        <span className="font-mono text-[10px] text-[#8a8075] dark:text-[#87807a]">{r.episodeId}</span>
                        <span>{r.trigger} → {r.action} → {r.outcome}</span>
                        {r.confidence < 0.5 && <span className="text-amber-600 text-[10px]">(low conf)</span>}
                      </div>
                    ))}
                  </div>
                )}
                {queryResults.semantic.count > 0 && (
                  <div>
                    <div className="text-[10px] font-semibold text-[#57534e] dark:text-[#a8a09a] mb-1">Semantic Memory ({queryResults.semantic.count})</div>
                    {queryResults.semantic.facts.slice(0, 5).map((r: any, i: number) => (
                      <div key={i} className="flex items-center gap-2 text-xs text-[#1c1917] dark:text-[#f0ece6] bg-[#f8f6f2] dark:bg-[#141210] px-2.5 py-1.5 rounded mb-1">
                        <span className="font-mono text-[10px] text-[#8a8075] dark:text-[#87807a]">{r.factId}</span>
                        <span>{r.subject} {r.predicate} {r.object}</span>
                        <span className="text-[10px]">(conf: {r.confidence.toFixed(2)})</span>
                        {r.isContested && <AlertTriangle className="size-3 text-amber-500" />}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Consolidation */}
          <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Zap className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
                <span className="text-xs font-semibold text-[#1c1917] dark:text-[#f0ece6]">Consolidation Engine</span>
              </div>
              <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">{health.consolidationStatus}</span>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={handleConsolidate} disabled={consolidating} className="px-3 py-1.5 bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-black text-xs font-medium rounded-lg hover:bg-[#1f5a3d] dark:hover:bg-[#3bc870] disabled:opacity-50">
                {consolidating ? <Loader2 className="size-3.5 animate-spin" /> : 'Run Consolidation'}
              </button>
              {consolidationResult && (
                <span className="text-[10px] text-[#57534e] dark:text-[#a8a09a] font-mono">
                  {consolidationResult.episodesProcessed} episodes · {consolidationResult.factsExtracted} facts · {consolidationResult.duration}ms
                </span>
              )}
            </div>
          </div>

          {/* Utilization */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] px-3 py-2.5">
              <div className="text-[10px] text-[#8a8075] dark:text-[#87807a]">Write Rate</div>
              <div className="text-sm font-bold text-[#1c1917] dark:text-[#f0ece6]">{health.writesLastMinute}/min</div>
            </div>
            <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] px-3 py-2.5">
              <div className="text-[10px] text-[#8a8075] dark:text-[#87807a]">Avg Write Rate</div>
              <div className="text-sm font-bold text-[#1c1917] dark:text-[#f0ece6]">{((stats as any)?.utilization?.writeRate || 0)}/min</div>
            </div>
            <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] px-3 py-2.5">
              <div className="text-[10px] text-[#8a8075] dark:text-[#87807a]">Circuit Breaker</div>
              <div className="text-sm font-bold text-[#1c1917] dark:text-[#f0ece6]">{((stats as any)?.utilization?.circuitBreakerLimit || 1000)}</div>
            </div>
            <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] px-3 py-2.5">
              <div className="text-[10px] text-[#8a8075] dark:text-[#87807a]">Rate Limit Hits</div>
              <div className="text-sm font-bold text-[#1c1917] dark:text-[#f0ece6]">{((stats as any)?.workingMemory?.rateLimitHits || 0)}</div>
            </div>
          </div>
        </div>
      )}

      {mode === 'write' && (
        <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4 space-y-3">
          <div className="flex items-center gap-2 mb-2">
            <Upload className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
            <span className="text-xs font-semibold text-[#1c1917] dark:text-[#f0ece6]">Write Memory Episode</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="text-[10px] font-medium text-[#57534e] dark:text-[#a8a09a] mb-1 block">Agent ID *</label>
              <input value={writeForm.agentId} onChange={e => setWriteForm(f => ({ ...f, agentId: e.target.value }))} placeholder="exec-ceo-ai" className="w-full rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder-[#8a8075] focus:outline-none focus:border-[#2b6f4c]" />
            </div>
            <div>
              <label className="text-[10px] font-medium text-[#57534e] dark:text-[#a8a09a] mb-1 block">Department *</label>
              <select value={writeForm.department} onChange={e => setWriteForm(f => ({ ...f, department: e.target.value }))} className="w-full rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] focus:outline-none focus:border-[#2b6f4c]">
                {['exec','sec','eng','mkt','sales','hr','ops','fin','legal','product'].map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-medium text-[#57534e] dark:text-[#a8a09a] mb-1 block">Trigger *</label>
              <input value={writeForm.trigger} onChange={e => setWriteForm(f => ({ ...f, trigger: e.target.value }))} placeholder="customer_complaint" className="w-full rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder-[#8a8075] focus:outline-none focus:border-[#2b6f4c]" />
            </div>
            <div>
              <label className="text-[10px] font-medium text-[#57534e] dark:text-[#a8a09a] mb-1 block">Action *</label>
              <input value={writeForm.action} onChange={e => setWriteForm(f => ({ ...f, action: e.target.value }))} placeholder="investigated_issue" className="w-full rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder-[#8a8075] focus:outline-none focus:border-[#2b6f4c]" />
            </div>
            <div>
              <label className="text-[10px] font-medium text-[#57534e] dark:text-[#a8a09a] mb-1 block">Outcome *</label>
              <select value={writeForm.outcome} onChange={e => setWriteForm(f => ({ ...f, outcome: e.target.value }))} className="w-full rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] focus:outline-none focus:border-[#2b6f4c]">
                <option value="success">success</option>
                <option value="failure">failure</option>
                <option value="pending">pending</option>
                <option value="unknown">unknown</option>
                <option value="partial">partial</option>
                <option value="error">error</option>
              </select>
            </div>
            <div>
              <label className="text-[10px] font-medium text-[#57534e] dark:text-[#a8a09a] mb-1 block">Trust Level</label>
              <select value={writeForm.trustLevel} onChange={e => setWriteForm(f => ({ ...f, trustLevel: e.target.value }))} className="w-full rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] focus:outline-none focus:border-[#2b6f4c]">
                {['L1','L2','L3','L4','L5'].map(l => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-medium text-[#57534e] dark:text-[#a8a09a] mb-1 block">Outcome Description</label>
              <input value={writeForm.outcomeDescription} onChange={e => setWriteForm(f => ({ ...f, outcomeDescription: e.target.value }))} placeholder="Found the root cause..." className="w-full rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder-[#8a8075] focus:outline-none focus:border-[#2b6f4c]" />
            </div>
            <div>
              <label className="text-[10px] font-medium text-[#57534e] dark:text-[#a8a09a] mb-1 block">Customer ID</label>
              <input value={writeForm.customerId} onChange={e => setWriteForm(f => ({ ...f, customerId: e.target.value }))} placeholder="acme-corp" className="w-full rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder-[#8a8075] focus:outline-none focus:border-[#2b6f4c]" />
            </div>
            <div>
              <label className="text-[10px] font-medium text-[#57534e] dark:text-[#a8a09a] mb-1 block">Task ID</label>
              <input value={writeForm.taskId} onChange={e => setWriteForm(f => ({ ...f, taskId: e.target.value }))} placeholder="T-101" className="w-full rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder-[#8a8075] focus:outline-none focus:border-[#2b6f4c]" />
            </div>
          </div>
          <button onClick={handleWrite} className="px-4 py-1.5 bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-black text-xs font-medium rounded-lg hover:bg-[#1f5a3d] dark:hover:bg-[#3bc870]">
            Write
          </button>
          {writeResult && (
            <div className={`text-xs p-2.5 rounded-lg ${writeResult.written ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300' : 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300'}`}>
              <span className="font-semibold">{writeResult.written ? 'Stored' : 'Rejected'}</span> · {writeResult.tier} · {writeResult.message}
            </div>
          )}
        </div>
      )}

      {mode === 'episodes' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={agentId}
              onChange={e => { setAgentId(e.target.value); loadEpisodes(e.target.value); }}
              placeholder="Filter by Agent ID"
              className="flex-1 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder-[#8a8075] focus:outline-none focus:border-[#2b6f4c]"
            />
          </div>
          {episodes.length === 0 ? (
            <div className="text-xs text-[#8a8075] dark:text-[#87807a] text-center py-8">No episodes found. Enter an agent ID to load episodes.</div>
          ) : (
            <div className="space-y-1">
              {episodes.map((ep: any) => (
                <div key={ep.episodeId} className="rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] px-3 py-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono text-[10px] text-[#8a8075] dark:text-[#87807a]">{ep.episodeId}</span>
                    <span className="font-semibold text-[#1c1917] dark:text-[#f0ece6]">{ep.agentId}</span>
                    <span className="text-[#8a8075]">{ep.department}</span>
                    <span className={`px-1 py-0.5 text-[10px] rounded font-medium ${
                      ep.outcome === 'success' ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' :
                      ep.outcome === 'failure' || ep.outcome === 'error' ? 'bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300' :
                      'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'
                    }`}>{ep.outcome}</span>
                  </div>
                  <div className="text-[10px] text-[#57534e] dark:text-[#a8a09a] mt-0.5">
                    {ep.trigger} → {ep.action}
                    {ep.customerId && <span> · {ep.customerId}</span>}
                    {ep.tokens && <span> · {ep.tokens} tokens</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {mode === 'facts' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={queryStr}
              onChange={e => { setQueryStr(e.target.value); loadFacts(e.target.value); }}
              placeholder="Search facts..."
              className="flex-1 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder-[#8a8075] focus:outline-none focus:border-[#2b6f4c]"
            />
          </div>
          {facts.length === 0 ? (
            <div className="text-xs text-[#8a8075] dark:text-[#87807a] text-center py-8">No facts found.</div>
          ) : (
            <div className="space-y-1">
              {facts.map((f: any) => (
                <div key={f.factId} className="rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] px-3 py-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono text-[10px] text-[#8a8075] dark:text-[#87807a]">{f.factId}</span>
                    <span className="font-semibold text-[#1c1917] dark:text-[#f0ece6]">{f.subject}</span>
                    <span className="text-[#8a8075]">{f.predicate}</span>
                    <span className="font-medium">{f.object}</span>
                    <span className="text-[10px]">conf: {f.confidence.toFixed(2)}</span>
                    {f.isContested && <AlertTriangle className="size-3 text-amber-500" />}
                    {f.supersededAt && <Archive className="size-3 text-[#8a8075]" />}
                  </div>
                  <div className="text-[10px] text-[#57534e] dark:text-[#a8a09a] mt-0.5">
                    {f.sourceAgentId} · {f.source}
                    {f.expiresAt && <span> · expires {new Date(f.expiresAt).toLocaleDateString()}</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}
