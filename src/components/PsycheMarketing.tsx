import * as React from 'react';
import { api } from '../api/client';
import { Brain, Sparkles, MessageCircle, RefreshCw, Hash, Target } from 'lucide-react';

type PsycheState = import('../../server/psyche/types').PsycheState;
type ContentBrief = import('../../server/psyche/types').ContentBrief;
type Hook = import('../../server/psyche/types').Hook;

const CHANNELS = [
  { id: 'instagram_reel', label: 'Instagram Reel' },
  { id: 'instagram_post', label: 'Instagram Post' },
  { id: 'instagram_story', label: 'Instagram Story' },
  { id: 'facebook_ad', label: 'Facebook Ad' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'blog_post', label: 'Blog Post' },
  { id: 'email', label: 'Email' },
  { id: 'landing_page', label: 'Landing Page' },
] as const;

const FW_COLORS: Record<string, string> = {
  cialdini: 'bg-violet-100 dark:bg-violet-950/30 text-violet-700 dark:text-violet-300 border-violet-200',
  aida: 'bg-blue-100 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200',
  pas: 'bg-rose-100 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200',
  bab: 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200',
  fab: 'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200',
  loss_aversion: 'bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-300 border-red-200',
  nlp: 'bg-cyan-100 dark:bg-cyan-950/30 text-cyan-700 dark:text-cyan-300 border-cyan-200',
  four_ps: 'bg-indigo-100 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 border-indigo-200',
  storytelling: 'bg-orange-100 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300 border-orange-200',
};

export function PsycheMarketing() {
  const [state, setState] = React.useState<PsycheState | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [productName, setProductName] = React.useState('');
  const [targetAudience, setTargetAudience] = React.useState('');
  const [goal, setGoal] = React.useState('');
  const [channel, setChannel] = React.useState('instagram_reel');
  const [brief, setBrief] = React.useState<ContentBrief | null>(null);
  const [generating, setGenerating] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const s = await api.psyche.state();
      setState(s as PsycheState);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load psyche data');
    } finally { setLoading(false); }
  }, []);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const handleGenerate = async () => {
    setGenerating(true); setError(null);
    try {
      const b = await api.psyche.brief({
        productName: productName || 'Product',
        targetAudience: targetAudience || 'target audience',
        goal: goal || 'conversion',
        channel,
      });
      setBrief(b as ContentBrief);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed');
    } finally { setGenerating(false); }
  };

  if (loading) return <div className="text-center py-12 text-sm text-[#8a8075]">Loading Psyche Marketing...</div>;
  if (error && !brief) return <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 p-4 text-xs text-rose-700">{error}</div>;

  return (
    <div className="space-y-6">
      <div className="border-b border-[#e8e4de] dark:border-[#2a2724] pb-3">
        <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
          <Brain className="size-5 text-rose-500" /> Psyche Marketing Architect
        </h2>
        <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mt-1">Neuroscience copywriting — Cialdini, AIDA, PAS, and more</p>
      </div>

      {/* Generate */}
      <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><Sparkles className="size-4 text-rose-500" /> Generate Content Brief</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
          <div>
            <label className="text-[10px] text-[#8a8075] block mb-1">Product Name</label>
            <input value={productName} onChange={e => setProductName(e.target.value)} placeholder="Aura" className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-transparent" />
          </div>
          <div>
            <label className="text-[10px] text-[#8a8075] block mb-1">Target Audience</label>
            <input value={targetAudience} onChange={e => setTargetAudience(e.target.value)} placeholder="GLP-1 users" className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-transparent" />
          </div>
          <div>
            <label className="text-[10px] text-[#8a8075] block mb-1">Goal</label>
            <input value={goal} onChange={e => setGoal(e.target.value)} placeholder="signups" className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-transparent" />
          </div>
          <div>
            <label className="text-[10px] text-[#8a8075] block mb-1">Channel</label>
            <select value={channel} onChange={e => setChannel(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-transparent">
              {CHANNELS.map(ch => <option key={ch.id} value={ch.id}>{ch.label}</option>)}
            </select>
          </div>
        </div>
        <button onClick={handleGenerate} disabled={generating} className="flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-rose-600 hover:bg-rose-700 text-white transition-all disabled:opacity-50">
          {generating ? <RefreshCw className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
          {generating ? 'Generating...' : 'Generate Brief'}
        </button>
      </div>

      {/* Generated Brief */}
      {brief && (
        <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4 space-y-4">
          <h3 className="text-sm font-semibold flex items-center gap-2"><MessageCircle className="size-4 text-rose-500" /> Content Brief</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div><span className="text-[#8a8075]">Channel:</span> <span className="font-medium">{CHANNELS.find(c => c.id === brief.channel)?.label}</span></div>
            <div><span className="text-[#8a8075]">Audience:</span> <span className="font-medium">{brief.targetAudience}</span></div>
            <div><span className="text-[#8a8075]">Goal:</span> <span className="font-medium">{brief.goal}</span></div>
            <div><span className="text-[#8a8075]">CTA:</span> <span className="font-medium">{brief.cta}</span></div>
          </div>
          <div>
            <span className="text-[10px] text-[#8a8075] block mb-1">Visual Direction</span>
            <p className="text-xs">{brief.visualDirection}</p>
          </div>
          <div>
            <span className="text-[10px] text-[#8a8075] block mb-1">Psychology Notes</span>
            <p className="text-xs">{brief.psychologyNotes}</p>
          </div>

          {/* Hooks */}
          <div>
            <h4 className="text-xs font-semibold mb-2 flex items-center gap-1.5"><Hash className="size-3" /> Generated Hooks ({brief.hooks.length})</h4>
            <div className="space-y-1.5">
              {brief.hooks.map((hook, i) => (
                <div key={i} className="flex items-start gap-2 p-2 rounded-lg border border-[#e8e4de] dark:border-[#2a2724]">
                  <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${FW_COLORS[hook.framework] || ''}`}>
                    {hook.framework}
                  </span>
                  <span className="text-xs flex-1">{hook.text}</span>
                  <span className="text-[10px] text-[#8a8075]">{hook.score}/10</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Active Frameworks */}
      {state?.config.activeFrameworks && (
        <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
          <h3 className="text-sm font-semibold mb-2 flex items-center gap-2"><Brain className="size-4 text-rose-500" /> Active Frameworks</h3>
          <div className="flex flex-wrap gap-2">
            {state.config.activeFrameworks.map(fw => (
              <span key={fw} className={`text-[10px] font-medium px-2 py-1 rounded-full border ${FW_COLORS[fw] || ''}`}>{fw}</span>
            ))}
          </div>
        </div>
      )}

      {/* Recent Briefs */}
      {state?.contentHistory && state.contentHistory.length > 0 && (
        <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><MessageCircle className="size-4 text-rose-500" /> Recent Briefs</h3>
          <div className="space-y-2">
            {state.contentHistory.slice(0, 5).map(b => (
              <div key={b.id} className="border border-[#e8e4de] dark:border-[#2a2724] rounded-lg p-3 text-xs">
                <div className="flex justify-between mb-1">
                  <span className="font-medium">{CHANNELS.find(c => c.id === b.channel)?.label || b.channel}</span>
                  <span className="text-[#8a8075]">{new Date(b.createdAt).toLocaleDateString()}</span>
                </div>
                <p className="text-[#57534e] dark:text-[#a8a09a] line-clamp-2">{b.goal} · {b.targetAudience}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
