import * as React from 'react';
import { api } from '../api/client';
import {
  Plus, Trash2, RefreshCw, Send, PlugZap, Plug,
  Loader2, AlertTriangle, CheckCircle, XCircle, MessageSquare,
} from 'lucide-react';

interface Channel {
  id: string; name: string; platform: string;
  enabled: boolean; config: Record<string, unknown>;
  createdAt: string; updatedAt: string;
}

interface ChannelMessage {
  id: string; channelId: string; direction: string;
  platform: string; content: string; contentType: string;
  platformMessageId: string | null;
  status: string; createdAt: string; sentAt: string | null;
  failedReason: string | null;
}

interface HealthInfo {
  status: string; channels: number; enabledChannels: number;
  connectedChannels: number; totalMessages: number;
  deliveryRate: number; adaptersReady: number; adaptersTotal: number;
}

interface StatsInfo {
  channels: number; enabledChannels: number; connectedChannels: number;
  totalMessages: number; sentMessages: number; failedMessages: number;
  messagesByChannel: Record<string, number>;
  channelsByPlatform: Record<string, number>;
}

type ViewTab = 'channels' | 'messages' | 'adapters' | 'manage';

export function ChannelGateway() {
  const [tab, setTab] = React.useState<ViewTab>('channels');
  const [channels, setChannels] = React.useState<Channel[]>([]);
  const [messages, setMessages] = React.useState<ChannelMessage[]>([]);
  const [adapters, setAdapters] = React.useState<Array<{ id: string; platform: string }>>([]);
  const [health, setHealth] = React.useState<HealthInfo | null>(null);
  const [stats, setStats] = React.useState<StatsInfo | null>(null);
  const [selectedChannelId, setSelectedChannelId] = React.useState<string>('');
  const [messageContent, setMessageContent] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [actionMsg, setActionMsg] = React.useState<string | null>(null);

  const showAction = (msg: string) => { setActionMsg(msg); setTimeout(() => setActionMsg(null), 3000); };

  const loadAll = React.useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [h, s, ch, ad] = await Promise.all([
        api.channels.health(),
        api.channels.stats(),
        api.channels.listChannels(),
        api.channels.listAdapters(),
      ]);
      setHealth(h as HealthInfo);
      setStats(s as StatsInfo);
      setChannels(ch as Channel[]);
      setAdapters(ad);
    } catch (e) { setError(String(e)); }
    finally { setLoading(false); }
  }, []);

  React.useEffect(() => { loadAll(); }, [loadAll]);

  const loadMessages = React.useCallback(async (channelId: string) => {
    if (!channelId) { setMessages([]); return; }
    try {
      setSelectedChannelId(channelId);
      const msgs = await api.channels.listMessages(channelId, undefined, 50);
      setMessages(msgs as unknown as ChannelMessage[]);
    } catch (e) { setError(String(e)); }
  }, []);

  const createChannel = async () => {
    const name = prompt('Channel name:');
    if (!name) return;
    const platform = prompt('Platform (telegram/discord/slack/custom):', 'telegram');
    if (!platform) return;
    try {
      await api.channels.createChannel({ name, platform });
      showAction(`Channel "${name}" created`);
      loadAll();
    } catch (e) { setError(String(e)); }
  };

  const sendMessage = async () => {
    if (!selectedChannelId || !messageContent) return;
    try {
      await api.channels.sendMessage({ channelId: selectedChannelId, content: messageContent });
      showAction('Message sent');
      setMessageContent('');
      loadMessages(selectedChannelId);
    } catch (e) { setError(String(e)); }
  };

  const connectChannel = async (channelId: string) => {
    try {
      const result = await api.channels.connectChannel(channelId);
      if (result.connected) showAction('Channel connected');
      else showAction(`Connection failed: ${result.error || 'unknown'}`);
      loadAll();
    } catch (e) { setError(String(e)); }
  };

  const disconnectChannel = async (channelId: string) => {
    try {
      await api.channels.disconnectChannel(channelId);
      showAction('Channel disconnected');
      loadAll();
    } catch (e) { setError(String(e)); }
  };

  const connStatus = React.useMemo(() => {
    if (!stats?.connectedChannels && !stats?.channels) return 'no-channels';
    if (stats?.connectedChannels === stats?.channels) return 'all-connected';
    if (stats?.connectedChannels && stats?.connectedChannels > 0) return 'partial';
    return 'none-connected';
  }, [stats]);

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="size-6 animate-spin text-[#2b6f4c]" />
      <span className="ml-3 text-sm text-[#57534e]">Loading Multi-Channel Gateway...</span>
    </div>
  );

  return (
    <div className="p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold text-[#1c1917] dark:text-[#f0ece6]">Multi-Channel Gateway</h1>
          <p className="text-sm text-[#57534e] dark:text-[#a8a09a] mt-1">
            Send and receive messages across Telegram, Discord, Slack, and custom channels
          </p>
        </div>
        <div className="flex items-center gap-3">
          {health && (
            <div className="flex items-center gap-2 text-xs text-[#57534e] dark:text-[#a8a09a]">
              <span className={`size-2 rounded-full ${
                health.status === 'healthy' ? 'bg-[#2b6f4c]' :
                health.status === 'degraded' ? 'bg-amber-500' : 'bg-red-500'
              }`} />
              {health.status}
            </div>
          )}
          <button onClick={loadAll} className="p-2 rounded-lg hover:bg-[#f8f6f2] dark:hover:bg-[#141210] text-[#57534e] dark:text-[#a8a09a]">
            <RefreshCw className="size-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-500/30 rounded-lg flex items-center gap-2 text-sm text-red-700 dark:text-red-400">
          <AlertTriangle className="size-4 shrink-0" />
          {error}
        </div>
      )}

      {actionMsg && (
        <div className="mb-4 p-3 bg-[#2b6f4c]/5 dark:bg-[#4ade80]/5 border border-[#2b6f4c]/20 dark:border-[#4ade80]/20 rounded-lg flex items-center gap-2 text-sm text-[#2b6f4c] dark:text-[#4ade80]">
          <CheckCircle className="size-4 shrink-0" />
          {actionMsg}
        </div>
      )}

      {/* Stats bar */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
        {[
          { label: 'Channels', value: stats?.channels ?? 0, color: 'text-[#2b6f4c]' },
          { label: 'Connected', value: stats?.connectedChannels ?? 0, color: connStatus === 'all-connected' ? 'text-[#2b6f4c]' : connStatus === 'none-connected' ? 'text-red-500' : 'text-amber-500' },
          { label: 'Messages', value: stats?.totalMessages ?? 0, color: 'text-blue-600' },
          { label: 'Sent', value: stats?.sentMessages ?? 0, color: 'text-[#2b6f4c]' },
          { label: 'Failed', value: stats?.failedMessages ?? 0, color: stats?.failedMessages ? 'text-red-500' : 'text-[#57534e]' },
        ].map(s => (
          <div key={s.label} className="bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg p-3">
            <div className="text-[10px] font-semibold text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">{s.label}</div>
            <div className={`text-lg font-semibold mt-1 ${s.color}`}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-4 border-b border-[#e8e4de] dark:border-[#2a2724]">
        {[
          { id: 'channels' as ViewTab, label: 'Channels', icon: PlugZap },
          { id: 'messages' as ViewTab, label: 'Messages', icon: MessageSquare },
          { id: 'adapters' as ViewTab, label: 'Adapters', icon: Plug },
          { id: 'manage' as ViewTab, label: 'Manage', icon: RefreshCw },
        ].map(t => {
          const Icon = t.icon;
          return (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-[#2b6f4c] dark:border-[#4ade80] text-[#2b6f4c] dark:text-[#4ade80]'
                  : 'border-transparent text-[#57534e] dark:text-[#a8a09a] hover:text-[#1c1917] dark:hover:text-[#f0ece6]'
              }`}>
              <Icon className="size-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ─── Channels Tab ──────────────────────────────────────────── */}
      {tab === 'channels' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <div className="text-sm text-[#57534e] dark:text-[#a8a09a]">{channels.length} channels configured</div>
            <button onClick={createChannel} className="flex items-center gap-2 px-3 py-2 bg-[#2b6f4c] hover:bg-[#1f5a3d] dark:bg-[#4ade80] dark:hover:bg-[#22c55e] text-white dark:text-[#1c1917] rounded-lg text-sm font-medium transition-all active:scale-95">
              <Plus className="size-4" />
              New Channel
            </button>
          </div>

          {channels.length === 0 ? (
            <div className="text-center py-12 text-sm text-[#8a8075] dark:text-[#87807a]">
              No channels configured. Click "New Channel" to add one.
            </div>
          ) : (
            <div className="space-y-2">
              {channels.map(ch => (
                <div key={ch.id} className="flex items-center justify-between bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg p-4 hover:border-[#d4cfc8] dark:hover:border-[#3a3633] transition-colors">
                  <div className="flex items-center gap-3">
                    <div className={`size-2 rounded-full ${ch.enabled ? 'bg-[#2b6f4c]' : 'bg-[#d4cfc8]'}`} />
                    <div>
                      <div className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">{ch.name}</div>
                      <div className="text-[11px] text-[#8a8075] dark:text-[#87807a]">{ch.platform} · {ch.id.slice(0, 8)}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => connectChannel(ch.id)}
                      className="p-2 rounded-lg hover:bg-[#f8f6f2] dark:hover:bg-[#141210] text-[#2b6f4c] dark:text-[#4ade80]" title="Connect">
                      <PlugZap className="size-4" />
                    </button>
                    <button onClick={() => disconnectChannel(ch.id)}
                      className="p-2 rounded-lg hover:bg-[#f8f6f2] dark:hover:bg-[#141210] text-amber-600" title="Disconnect">
                      <Plug className="size-4" />
                    </button>
                    <button onClick={() => {
                      if (window.confirm(`Delete channel "${ch.name}"?`)) {
                        api.channels.deleteChannel(ch.id).then(() => { showAction('Channel deleted'); loadAll(); }).catch(e => setError(String(e)));
                      }
                    }} className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/20 text-red-500" title="Delete">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─── Messages Tab ──────────────────────────────────────────── */}
      {tab === 'messages' && (
        <div>
          <div className="flex items-center gap-3 mb-4 flex-wrap">
            <select value={selectedChannelId} onChange={e => loadMessages(e.target.value)}
              className="px-3 py-2 border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-sm bg-white dark:bg-[#1c1917] text-[#1c1917] dark:text-[#f0ece6]">
              <option value="">Select a channel...</option>
              {channels.map(ch => (
                <option key={ch.id} value={ch.id}>{ch.name} ({ch.platform})</option>
              ))}
            </select>

            {selectedChannelId && (
              <>
                <input value={messageContent} onChange={e => setMessageContent(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 px-3 py-2 border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-sm bg-white dark:bg-[#1c1917] text-[#1c1917] dark:text-[#f0ece6] placeholder:text-[#8a8075]" />
                <button onClick={sendMessage} disabled={!messageContent}
                  className="flex items-center gap-2 px-3 py-2 bg-[#2b6f4c] hover:bg-[#1f5a3d] dark:bg-[#4ade80] dark:hover:bg-[#22c55e] text-white dark:text-[#1c1917] rounded-lg text-sm font-medium disabled:opacity-50 transition-all active:scale-95">
                  <Send className="size-4" />
                  Send
                </button>
              </>
            )}
          </div>

          {!selectedChannelId && (
            <div className="text-center py-12 text-sm text-[#8a8075] dark:text-[#87807a]">
              Select a channel to view messages
            </div>
          )}

          {selectedChannelId && messages.length === 0 && (
            <div className="text-center py-12 text-sm text-[#8a8075] dark:text-[#87807a]">
              No messages in this channel
            </div>
          )}

          {selectedChannelId && messages.length > 0 && (
            <div className="space-y-2">
              {messages.map(msg => (
                <div key={msg.id} className="bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg p-3">
                  <div className="flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                        msg.direction === 'outbound' ? 'bg-blue-50 dark:bg-blue-950/20 text-blue-600' : 'bg-[#2b6f4c]/10 text-[#2b6f4c]'
                      }`}>{msg.direction}</span>
                      <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                        msg.status === 'sent' ? 'bg-[#2b6f4c]/10 text-[#2b6f4c]' :
                        msg.status === 'failed' ? 'bg-red-50 text-red-600' :
                        'bg-amber-50 text-amber-600'
                      }`}>{msg.status}</span>
                    </div>
                    <span className="text-[10px] text-[#8a8075]">{new Date(msg.createdAt).toLocaleString()}</span>
                  </div>
                  <div className="text-sm text-[#1c1917] dark:text-[#f0ece6]">{msg.content}</div>
                  {msg.failedReason && (
                    <div className="text-[11px] text-red-500 mt-1">Failed: {msg.failedReason}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─── Adapters Tab ──────────────────────────────────────────── */}
      {tab === 'adapters' && (
        <div>
          <div className="text-sm text-[#57534e] dark:text-[#a8a09a] mb-4">{adapters.length} registered adapters</div>
          {adapters.length === 0 ? (
            <div className="text-center py-12 text-sm text-[#8a8075] dark:text-[#87807a]">No adapters registered</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {adapters.map(ad => (
                <div key={ad.id} className="bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg p-4">
                  <div className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">{ad.id}</div>
                  <div className="text-[11px] text-[#8a8075] dark:text-[#87807a] mt-1">Platform: {ad.platform}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─── Manage Tab ────────────────────────────────────────────── */}
      {tab === 'manage' && (
        <div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg p-4">
              <h3 className="text-sm font-semibold text-[#1c1917] dark:text-[#f0ece6] mb-3">Lifecycle</h3>
              <div className="flex gap-2">
                <button onClick={() => api.channels.start().then(() => showAction('Gateway started')).catch(e => setError(String(e)))}
                  className="px-3 py-2 bg-[#2b6f4c] hover:bg-[#1f5a3d] text-white rounded-lg text-sm font-medium transition-all active:scale-95">
                  Start
                </button>
                <button onClick={() => api.channels.stop().then(() => showAction('Gateway stopped')).catch(e => setError(String(e)))}
                  className="px-3 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg text-sm font-medium transition-all active:scale-95">
                  Stop
                </button>
              </div>
            </div>

            <div className="bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg p-4">
              <h3 className="text-sm font-semibold text-[#1c1917] dark:text-[#f0ece6] mb-3">Maintenance</h3>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => api.channels.clear().then(() => { showAction('Cleared all data'); loadAll(); }).catch(e => setError(String(e)))}
                  className="px-3 py-2 border border-red-200 dark:border-red-500/30 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg text-sm font-medium transition-all active:scale-95">
                  Clear All
                </button>
                <button onClick={() => api.channels.evictExpired().then(r => showAction(`Evicted ${r.evicted} expired messages`)).catch(e => setError(String(e)))}
                  className="px-3 py-2 border border-[#e8e4de] dark:border-[#2a2724] text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] rounded-lg text-sm font-medium transition-all active:scale-95">
                  Evict Expired
                </button>
              </div>
            </div>

            <div className="bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg p-4">
              <h3 className="text-sm font-semibold text-[#1c1917] dark:text-[#f0ece6] mb-3">Export / Import</h3>
              <div className="flex gap-2">
                <button onClick={() => api.channels.exportData().then(data => {
                  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
                  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'channels-export.json'; a.click();
                  showAction('Data exported');
                }).catch(e => setError(String(e)))}
                  className="px-3 py-2 border border-[#e8e4de] dark:border-[#2a2724] text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] rounded-lg text-sm font-medium transition-all active:scale-95">
                  Export
                </button>
                <input type="file" accept=".json" className="hidden" id="import-input"
                  onChange={e => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    file.text().then(text => {
                      api.channels.importData(JSON.parse(text)).then(r => { showAction(`Imported ${r.imported} items`); loadAll(); }).catch(e => setError(String(e)));
                    }).catch(e => setError(String(e)));
                  }} />
                <label htmlFor="import-input"
                  className="px-3 py-2 border border-[#e8e4de] dark:border-[#2a2724] text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] rounded-lg text-sm font-medium cursor-pointer transition-all">
                  Import
                </label>
              </div>
            </div>

            <div className="bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg p-4">
              <h3 className="text-sm font-semibold text-[#1c1917] dark:text-[#f0ece6] mb-3">Health</h3>
              {health ? (
                <div className="text-xs text-[#57534e] dark:text-[#a8a09a] space-y-1">
                  <div>Status: <span className="font-medium">{health.status}</span></div>
                  <div>Delivery Rate: <span className="font-medium">{(health.deliveryRate * 100).toFixed(1)}%</span></div>
                  <div>Adapters: <span className="font-medium">{health.adaptersReady}/{health.adaptersTotal}</span></div>
                  <div>Connected: <span className="font-medium">{health.connectedChannels}/{health.channels}</span></div>
                </div>
              ) : <div className="text-sm text-[#8a8075]">No health data</div>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
