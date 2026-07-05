import * as React from 'react';
import { api } from '../api/client';
import { Search, BookOpen, Plus, RefreshCw, AlertTriangle, CheckCircle2, XCircle, FileText, BookMarked, TrendingUp, Archive, Info, Loader2 } from 'lucide-react';

type KnowledgeEntry = import('../../server/knowledge/types').KnowledgeEntry;
type KnowledgeResult = import('../../server/knowledge/types').KnowledgeResult;
type KnowledgeCategory = import('../../server/knowledge/types').KnowledgeCategory;

const CATEGORY_LABELS: Record<string, string> = {
  sop: 'SOP', policy: 'Policy', lesson: 'Lesson Learned',
  customer: 'Customer', campaign: 'Campaign', incident: 'Incident',
  evaluation: 'Evaluation', prompt: 'Prompt', product: 'Product',
  competitive: 'Competitive Intel', business: 'Business', strategy: 'Strategy',
};

const CATEGORY_ICONS: Record<string, string> = {
  sop: '📋', policy: '🛡️', lesson: '💡', customer: '👤',
  campaign: '📢', incident: '🚨', evaluation: '🔬', prompt: '💬',
  product: '📦', competitive: '🔍', business: '💰', strategy: '🧠',
};

function timeAgo(ts: string): string {
  const sec = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (sec < 60) return 'just now';
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

function ConfidenceBadge({ confidence }: { confidence: number }) {
  let color = 'text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/30';
  if (confidence >= 0.9) color = 'text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/30';
  else if (confidence >= 0.75) color = 'text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-950/30';
  else if (confidence >= 0.6) color = 'text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-950/30';
  else color = 'text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-950/30';
  return <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold ${color}`}>{(confidence * 100).toFixed(0)}%</span>;
}

function AccessBadge({ level }: { level: string }) {
  const colors: Record<string, string> = {
    founder: 'text-purple-600 dark:text-purple-400 bg-purple-100 dark:bg-purple-950/30',
    l5: 'text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-950/30',
    l4: 'text-orange-600 dark:text-orange-400 bg-orange-100 dark:bg-orange-950/30',
    l3: 'text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-950/30',
    public: 'text-green-600 dark:text-green-400 bg-green-100 dark:bg-green-950/30',
  };
  return <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold ${colors[level] || colors.public}`}>{level.toUpperCase()}</span>;
}

export default function KnowledgeSystem() {
  const [query, setQuery] = React.useState('');
  const [results, setResults] = React.useState<KnowledgeResult[]>([]);
  const [totalResults, setTotalResults] = React.useState(0);
  const [searchMethod, setSearchMethod] = React.useState('');
  const [queryTimeMs, setQueryTimeMs] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const [allEntries, setAllEntries] = React.useState<KnowledgeEntry[]>([]);
  const [stats, setStats] = React.useState<Record<string, unknown>>({});
  const [showWrite, setShowWrite] = React.useState(false);
  const [writeForm, setWriteForm] = React.useState({
    title: '', content: '', category: 'sop' as KnowledgeCategory,
    sourceAgent: 'founder', tags: '', accessLevel: 'public' as 'public' | 'l3' | 'l4' | 'l5' | 'founder',
  });
  const [writeStatus, setWriteStatus] = React.useState<{ ok: boolean; message: string } | null>(null);
  const [selectedCategory, setSelectedCategory] = React.useState<string | null>(null);
  const [selectedEntry, setSelectedEntry] = React.useState<KnowledgeEntry | null>(null);

  const loadAll = React.useCallback(async () => {
    try {
      const data = await api.knowledge.list();
      setAllEntries(data.entries || []);
      const s = await api.knowledge.stats();
      setStats(s as Record<string, unknown>);
    } catch { }
  }, []);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const handleSearch = async () => {
    if (!query.trim()) return;
    setLoading(true);
    try {
      const result = await api.knowledge.search({ query: query.trim(), maxResults: 20 });
      setResults(result.results || []);
      setTotalResults(result.totalResults || 0);
      setSearchMethod(result.searchMethod || '');
      setQueryTimeMs(result.queryTimeMs || 0);
      setSelectedEntry(null);
    } catch {
      setResults([]);
    } finally { setLoading(false); }
  };

  const handleWrite = async () => {
    if (!writeForm.title.trim() || !writeForm.content.trim()) return;
    setWriteStatus(null);
    try {
      const result = await api.knowledge.write({
        title: writeForm.title,
        content: writeForm.content,
        category: writeForm.category as KnowledgeEntry['category'],
        sourceAgent: writeForm.sourceAgent,
        sourceAgentTrustLevel: 5,
        sourceAgentScore: 10,
        tags: writeForm.tags.split(',').map(t => t.trim()).filter(Boolean),
        accessLevel: writeForm.accessLevel,
      });
      if (result.accepted) {
        setWriteStatus({ ok: true, message: 'Knowledge stored successfully' });
        setWriteForm({ title: '', content: '', category: 'sop' as KnowledgeCategory, sourceAgent: 'founder', tags: '', accessLevel: 'public' });
        setShowWrite(false);
        loadAll();
      } else {
        setWriteStatus({ ok: false, message: (result as any).reason || 'Rejected by QA gate' });
      }
    } catch (err: any) {
      setWriteStatus({ ok: false, message: err?.message || 'Write failed' });
    }
  };

  const filtered = selectedCategory
    ? allEntries.filter(e => e.category === selectedCategory)
    : allEntries;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold dark:text-white flex items-center gap-2">
            <BookMarked className="size-6 text-indigo-500" />
            Business Brain
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Knowledge base — search, browse, and contribute to collective intelligence
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => { setShowWrite(!showWrite); setWriteStatus(null); }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium transition-colors">
            <Plus className="size-4" />
            Write Knowledge
          </button>
          <button onClick={loadAll}
            className="inline-flex items-center gap-2 px-3 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-sm transition-colors">
            <RefreshCw className="size-4" />
          </button>
        </div>
      </div>

      {showWrite && (
        <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-semibold dark:text-white">New Knowledge Entry</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Title</label>
              <input value={writeForm.title} onChange={e => setWriteForm(p => ({ ...p, title: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 dark:text-white text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Category</label>
              <select value={writeForm.category} onChange={e => setWriteForm(p => ({ ...p, category: e.target.value as KnowledgeCategory }))}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 dark:text-white text-sm">
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{CATEGORY_ICONS[k]} {v}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Content</label>
            <textarea value={writeForm.content} onChange={e => setWriteForm(p => ({ ...p, content: e.target.value }))} rows={6}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 dark:text-white text-sm font-mono" />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Source Agent</label>
              <input value={writeForm.sourceAgent} onChange={e => setWriteForm(p => ({ ...p, sourceAgent: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 dark:text-white text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Tags (comma-separated)</label>
              <input value={writeForm.tags} onChange={e => setWriteForm(p => ({ ...p, tags: e.target.value }))} placeholder="ai, governance, policy"
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 dark:text-white text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Access Level</label>
              <select value={writeForm.accessLevel} onChange={e => setWriteForm(p => ({ ...p, accessLevel: e.target.value as any }))}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 dark:text-white text-sm">
                <option value="public">Public</option>
                <option value="l3">L3+</option>
                <option value="l4">L4+</option>
                <option value="l5">L5+</option>
                <option value="founder">Founder Only</option>
              </select>
            </div>
          </div>
          {writeStatus && (
            <div className={`flex items-start gap-2 p-3 rounded-lg text-sm ${writeStatus.ok ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300' : 'bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'}`}>
              {writeStatus.ok ? <CheckCircle2 className="size-4 mt-0.5 shrink-0" /> : <XCircle className="size-4 mt-0.5 shrink-0" />}
              <span>{writeStatus.message}</span>
            </div>
          )}
          <div className="flex gap-2">
            <button onClick={handleWrite}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium transition-colors">
              Submit for Review
            </button>
            <button onClick={() => setShowWrite(false)}
              className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-sm transition-colors">
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
        <div className="flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
            <input value={query} onChange={e => setQuery(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSearch()}
              placeholder="Search the Business Brain..."
              className="w-full pl-10 pr-4 py-2.5 border border-slate-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500" />
          </div>
          <button onClick={handleSearch} disabled={loading}
            className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-400 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2">
            {loading ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
            Search
          </button>
        </div>
        {queryTimeMs > 0 && (
          <p className="text-xs text-slate-400 mt-2">
            {totalResults} results in {queryTimeMs}ms via {searchMethod} search
          </p>
        )}
      </div>

      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-3">
          <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Categories</h3>
            <button onClick={() => setSelectedCategory(null)}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${!selectedCategory ? 'bg-indigo-100 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 font-medium' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'}`}>
              All ({allEntries.length})
            </button>
            {(stats as any).byCategory && Object.entries((stats as any).byCategory as Record<string, number>).map(([cat, count]) => (
              <button key={cat} onClick={() => setSelectedCategory(cat)}
                className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${selectedCategory === cat ? 'bg-indigo-100 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 font-medium' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'}`}>
                {CATEGORY_ICONS[cat] || '📄'} {CATEGORY_LABELS[cat] || cat} <span className="text-slate-400 ml-1">({count})</span>
              </button>
            ))}
          </div>
        </div>

        <div className="col-span-9 space-y-4">
          {results.length > 0 && (
            <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
              <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">Search Results</h3>
              <div className="space-y-3">
                {results.map(r => (
                  <div key={r.entry.id} onClick={() => setSelectedEntry(r.entry)}
                    className="p-4 bg-slate-50 dark:bg-slate-700/30 rounded-lg border border-slate-200 dark:border-slate-600 cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-500 transition-colors">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span>{CATEGORY_ICONS[r.entry.category]}</span>
                          <span className="text-xs text-slate-400 uppercase">{CATEGORY_LABELS[r.entry.category]}</span>
                          <ConfidenceBadge confidence={r.entry.confidence} />
                          <AccessBadge level={r.entry.accessLevel} />
                        </div>
                        <h4 className="font-medium dark:text-white text-sm">{r.entry.title}</h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{r.entry.content.slice(0, 200)}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-lg font-bold text-indigo-600 dark:text-indigo-400">{(r.relevanceScore * 100).toFixed(0)}%</div>
                        <div className="text-xs text-slate-400">{r.searchMethod}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mt-2 text-xs text-slate-400">
                      <span>by {r.entry.sourceAgent}</span>
                      <span>·</span>
                      <span>{timeAgo(r.entry.createdAt)}</span>
                      <span>·</span>
                      <span>{r.entry.accessedCount} views</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {selectedEntry && (
            <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-lg">{CATEGORY_ICONS[selectedEntry.category]}</span>
                  <span className="text-xs text-slate-400 uppercase">{CATEGORY_LABELS[selectedEntry.category]}</span>
                  <ConfidenceBadge confidence={selectedEntry.confidence} />
                  <AccessBadge level={selectedEntry.accessLevel} />
                </div>
                <button onClick={() => setSelectedEntry(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                  <XCircle className="size-5" />
                </button>
              </div>
              <h2 className="text-xl font-bold dark:text-white mb-4">{selectedEntry.title}</h2>
              <div className="prose prose-sm dark:prose-invert max-w-none">
                <div className="bg-slate-50 dark:bg-slate-700/30 rounded-lg p-4 text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans leading-relaxed">
                  {selectedEntry.content}
                </div>
              </div>
              {selectedEntry.tags.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-4">
                  {selectedEntry.tags.map(tag => (
                    <span key={tag} className="px-2 py-1 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-md text-xs">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-4 mt-4 text-xs text-slate-400">
                <span>Source: {selectedEntry.sourceAgent}</span>
                <span>Created: {new Date(selectedEntry.createdAt).toLocaleDateString()}</span>
                <span>Updated: {timeAgo(selectedEntry.updatedAt)}</span>
                <span>{selectedEntry.accessedCount} views</span>
              </div>
            </div>
          )}

          {results.length === 0 && !selectedEntry && (
            <div className="bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-6">
              <h3 className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">
                {selectedCategory ? `${CATEGORY_LABELS[selectedCategory]} (${filtered.length})` : 'All Knowledge'}
              </h3>
              <div className="space-y-2">
                {filtered.slice(0, 50).map(entry => (
                  <div key={entry.id} onClick={() => setSelectedEntry(entry)}
                    className="flex items-start gap-3 p-3 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700/30 cursor-pointer transition-colors">
                    <span className="text-lg mt-0.5">{CATEGORY_ICONS[entry.category]}</span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm dark:text-white">{entry.title}</span>
                        <ConfidenceBadge confidence={entry.confidence} />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">{entry.content.slice(0, 120)}</p>
                      <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
                        <span>{entry.sourceAgent}</span>
                        <span>·</span>
                        <span>{timeAgo(entry.createdAt)}</span>
                        <span>·</span>
                        <span>{entry.accessedCount} views</span>
                      </div>
                    </div>
                  </div>
                ))}
                {filtered.length === 0 && (
                  <p className="text-sm text-slate-400 py-8 text-center">No knowledge entries yet. Seed the database or write your first entry.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
