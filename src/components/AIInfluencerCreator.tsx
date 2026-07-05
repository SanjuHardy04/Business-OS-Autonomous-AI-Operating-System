import * as React from 'react';
import { api } from '../api/client';
import { Video, Sparkles, Play, Users, DollarSign, Film, Loader2 } from 'lucide-react';

type InfluencerState = import('../../server/influencer/types').InfluencerState;
type InfluencerProfile = import('../../server/influencer/types').InfluencerProfile;

type FormatId = 'instagram_reel' | 'tiktok' | 'facebook_ad' | 'youtube_short';

const FORMAT_OPTIONS: { id: FormatId; label: string }[] = [
  { id: 'instagram_reel', label: 'Instagram Reel' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'facebook_ad', label: 'Facebook Ad' },
  { id: 'youtube_short', label: 'YouTube Short' },
];

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    active: 'bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
    paused: 'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
    creating: 'bg-blue-100 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
  };
  return <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${colors[status] || colors.active}`}>{status}</span>;
}

export function AIInfluencerCreator() {
  const [state, setState] = React.useState<InfluencerState | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [selectedInfluencer, setSelectedInfluencer] = React.useState<string | null>(null);
  const [script, setScript] = React.useState('');
  const [format, setFormat] = React.useState<FormatId>('instagram_reel');
  const [generating, setGenerating] = React.useState(false);
  const [genResult, setGenResult] = React.useState<{ videoUrl: string; status: string; error?: string } | null>(null);

  const loadAll = React.useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const s = await api.influencer.state();
      setState(s as InfluencerState);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load influencer data');
    } finally { setLoading(false); }
  }, []);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const handleGenerate = async () => {
    if (!selectedInfluencer || !script.trim()) return;
    setGenerating(true); setGenResult(null); setError(null);
    try {
      const r = await api.influencer.generate({
        characterId: selectedInfluencer,
        script: script.trim(),
        format,
        duration: 15,
      });
      setGenResult(r as { videoUrl: string; status: string; error?: string });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Generation failed');
    } finally { setGenerating(false); }
  };

  if (loading) return <div className="text-center py-12 text-sm text-[#8a8075]">Loading AI Influencer Creator...</div>;
  if (error && !state) return <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 p-4 text-xs text-rose-700">{error}</div>;
  if (!state) return <div className="text-center py-12 text-sm text-[#8a8075]">No influencer data yet</div>;

  const { config, influencers, pendingVideos, totalVideosGenerated, totalCost } = state;
  const selected = influencers.find(i => i.id === selectedInfluencer);

  return (
    <div className="space-y-6">
      <div className="border-b border-[#e8e4de] dark:border-[#2a2724] pb-3">
        <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
          <Users className="size-5 text-violet-500" /> AI Influencer Creator
        </h2>
        <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mt-1">25 AI avatars × Higgsfield.ai — consistent characters, daily content</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-3">
          <div className="text-[10px] text-[#8a8075]">Influencers</div>
          <div className="text-lg font-bold text-violet-600 dark:text-violet-400">{influencers.length}</div>
        </div>
        <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-3">
          <div className="text-[10px] text-[#8a8075]">Videos Generated</div>
          <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{totalVideosGenerated}</div>
        </div>
        <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-3">
          <div className="text-[10px] text-[#8a8075]">Pending</div>
          <div className="text-lg font-bold text-amber-600 dark:text-amber-400">{pendingVideos}</div>
        </div>
        <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-3">
          <div className="text-[10px] text-[#8a8075]">Total Cost</div>
          <div className="text-lg font-bold text-rose-600 dark:text-rose-400">${totalCost.toFixed(2)}</div>
        </div>
      </div>

      {/* Connection Status */}
      <div className={`rounded-xl border p-3 text-xs ${config.status === 'connected' ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300' : 'border-amber-200 dark:border-amber-500/20 bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-300'}`}>
        {config.status === 'connected'
          ? '⚡ Higgsfield.ai connected — ready to generate videos'
          : '⚠️ Higgsfield.ai not connected. Go to Settings > Connections to configure API key or MCP server.'}
      </div>

      {/* Generate */}
      <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><Film className="size-4 text-violet-500" /> Generate Video</h3>
        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <label className="text-[10px] text-[#8a8075] block mb-1">Influencer</label>
            <select value={selectedInfluencer || ''} onChange={e => setSelectedInfluencer(e.target.value)} className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-transparent">
              <option value="">Select...</option>
              {influencers.filter(i => i.status === 'active').map(inf => (
                <option key={inf.id} value={inf.id}>{inf.name} ({inf.niche})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] text-[#8a8075] block mb-1">Format</label>
            <select value={format} onChange={e => setFormat(e.target.value as FormatId)} className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-transparent">
              {FORMAT_OPTIONS.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </div>
        </div>
        <div className="mb-3">
          <label className="text-[10px] text-[#8a8075] block mb-1">Script</label>
          <textarea value={script} onChange={e => setScript(e.target.value)} rows={3} placeholder="Write the script for your AI influencer to say..." className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-transparent resize-none" />
        </div>
        <button onClick={handleGenerate} disabled={generating || !selectedInfluencer || !script.trim()} className="flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-violet-600 hover:bg-violet-700 text-white transition-all disabled:opacity-50">
          {generating ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
          {generating ? 'Generating...' : 'Generate Video'}
        </button>

        {/* Generation Result */}
        {genResult && (
          <div className={`mt-3 p-3 rounded-lg border text-xs ${genResult.status === 'completed' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : genResult.status === 'processing' ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>
            {genResult.status === 'completed' && '✅ Video generated successfully!'}
            {genResult.status === 'processing' && '⏳ Video processing...'}
            {genResult.status === 'failed' && `❌ ${genResult.error || 'Generation failed'}`}
            {genResult.videoUrl && <a href={genResult.videoUrl} target="_blank" className="block mt-1 underline">View video →</a>}
          </div>
        )}
      </div>

      {/* Influencer Grid */}
      <div>
        <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><Users className="size-4" /> AI Influencer Army ({influencers.length})</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
          {influencers.map(inf => (
            <button key={inf.id} onClick={() => setSelectedInfluencer(inf.id)}
              className={`text-left rounded-xl border p-3 transition-all ${selectedInfluencer === inf.id ? 'border-violet-400 dark:border-violet-500 bg-violet-50 dark:bg-violet-950/20' : 'border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] hover:border-violet-200 dark:hover:border-violet-500/30'}`}>
              <div className="text-xs font-medium truncate">{inf.name}</div>
              <div className="text-[10px] text-[#8a8075] truncate mt-0.5">{inf.niche}</div>
              <div className="mt-1.5"><StatusBadge status={inf.status} /></div>
            </button>
          ))}
        </div>
      </div>

      {/* Selected Detail */}
      {selected && (
        <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4">
          <h3 className="text-sm font-semibold mb-2">{selected.name}</h3>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div><span className="text-[#8a8075]">Niche:</span> {selected.niche}</div>
            <div><span className="text-[#8a8075]">Personality:</span> {selected.personality}</div>
            <div><span className="text-[#8a8075]">Content Angle:</span> {selected.contentAngle}</div>
            <div><span className="text-[#8a8075]">Avatar Style:</span> {selected.avatarStyle}</div>
          </div>
        </div>
      )}

      {/* Error */}
      {error && <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 p-4 text-xs text-rose-700">{error}</div>}
    </div>
  );
}
