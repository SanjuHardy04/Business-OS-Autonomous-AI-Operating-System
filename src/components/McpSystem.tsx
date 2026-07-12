import * as React from 'react';
import { Plug, PlugZap, List, Shield, Activity, RefreshCw, Loader2, AlertTriangle, Plus, Trash2, Play, Square, Eye, X, Search, Clock, Server, Wifi, WifiOff } from 'lucide-react';
import { api } from '../api/client';

interface McpServer {
  id: string;
  transport: { type: string; command?: string; url?: string; timeoutMs?: number; retryCount?: number };
  status: string;
  tools: { name: string; description: string; inputSchema: unknown }[];
  resources: { uri: string; name: string; description: string }[];
  prompts: { name: string; description: string }[];
  lastSeen?: string;
  error?: string;
  enabled: boolean;
  serverInfo?: { name: string; version: string };
}

interface McpConfig {
  servers: McpServer[];
  autoDiscovery: boolean;
  maxToolsPerServer: number;
  healthCheckIntervalMs: number;
}

interface AgentPermission {
  agentId: string;
  allowedTools: string[];
  blockedTools: string[];
  allowedServers: string[];
  maxCallsPerMinute: number;
}

interface AuditEntry {
  id: string; timestamp: string; agentId?: string; serverId: string; toolName: string;
  result: string; durationMs: number; error?: string;
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 10) return 'just now';
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function Skeleton() {
  return (
    <div className="space-y-3 animate-pulse">
      {[1, 2, 3].map(i => (
        <div key={i} className="h-20 rounded-xl bg-[var(--color-surface-secondary)]/50" />
      ))}
    </div>
  );
}

function AddServerModal({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const [id, setId] = React.useState('');
  const [transportType, setTransportType] = React.useState<'stdio' | 'streamable-http'>('streamable-http');
  const [url, setUrl] = React.useState('');
  const [command, setCommand] = React.useState('');
  const [apiKey, setApiKey] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState('');

  const handleSubmit = async () => {
    if (!id.trim()) { setError('Server ID is required'); return; }
    setSubmitting(true);
    setError('');
    try {
      await api.mcp.add({
        id: id.trim(),
        transport: {
          type: transportType,
          ...(transportType === 'streamable-http' ? { url: url || undefined, apiKey: apiKey || undefined } : { command: command || undefined }),
          timeoutMs: 30000,
          retryCount: 3,
        },
        status: 'disconnected',
        enabled: true,
          tools: [], resources: [], prompts: [],
          serverInfo: undefined, capabilities: undefined,
      });
      onAdded();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to add server');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div className="w-full max-w-md rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-lg" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-bold text-[var(--color-text)]">Add MCP Server</h2>
          <button onClick={onClose} className="text-[var(--color-muted)] hover:text-[var(--color-text)]"><X className="size-4" /></button>
        </div>
        <div className="space-y-3">
          <div>
            <label className="text-xs text-[var(--color-muted)] block mb-1">Server ID</label>
            <input value={id} onChange={e => setId(e.target.value)} placeholder="my-database-server" className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-secondary)] outline-none focus:border-indigo-500" />
          </div>
          <div>
            <label className="text-xs text-[var(--color-muted)] block mb-1">Transport</label>
            <select value={transportType} onChange={e => setTransportType(e.target.value as any)} className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-secondary)] outline-none focus:border-indigo-500">
              <option value="streamable-http">Streamable HTTP</option>
              <option value="stdio">STDIO</option>
            </select>
          </div>
          {transportType === 'streamable-http' && (
            <>
              <div>
                <label className="text-xs text-[var(--color-muted)] block mb-1">URL</label>
                <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://mcp.example.com" className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-secondary)] outline-none focus:border-indigo-500" />
              </div>
              <div>
                <label className="text-xs text-[var(--color-muted)] block mb-1">API Key (optional)</label>
                <input value={apiKey} onChange={e => setApiKey(e.target.value)} placeholder="sk-..." type="password" className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-secondary)] outline-none focus:border-indigo-500" />
              </div>
            </>
          )}
          {transportType === 'stdio' && (
            <div>
              <label className="text-xs text-[var(--color-muted)] block mb-1">Command</label>
              <input value={command} onChange={e => setCommand(e.target.value)} placeholder="npx @modelcontextprotocol/server-filesystem" className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-secondary)] outline-none focus:border-indigo-500" />
            </div>
          )}
          {error && <div className="text-xs text-red-500">{error}</div>}
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} className="flex-1 px-3 py-2 text-xs rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-surface-secondary)] transition-colors text-[var(--color-text)]">Cancel</button>
            <button onClick={handleSubmit} disabled={submitting} className="flex-1 px-3 py-2 text-xs rounded-lg bg-indigo-500 text-white hover:bg-indigo-600 transition-colors disabled:opacity-50">{submitting ? 'Adding...' : 'Add Server'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

const DEMO_SERVERS = [
  {
    id: 'meta-ads',
    name: 'Meta Ads',
    description: 'Facebook & Instagram ad management — campaigns, spend, audience insights, ad creative',
    icon: '📊',
    url: 'https://mcp.meta.com/ads/v1',
    command: 'npx @meta/ads-mcp',
    tools: 29,
  },
  {
    id: 'google-ads',
    name: 'Google Ads',
    description: 'Google search & display advertising — campaigns, keywords, conversions, ROAS tracking',
    icon: '🔍',
    url: 'https://mcp.googleapis.com/ads/v1',
    command: 'npx @google-ads/mcp',
    tools: 20,
  },
  {
    id: 'resend',
    name: 'Resend (Email)',
    description: 'Transactional & marketing email delivery — send, track opens/clicks, manage audiences',
    icon: '✉️',
    url: 'https://mcp.resend.com/api',
    command: 'npx resend-mcp',
    tools: 10,
  },
  {
    id: 'zendesk',
    name: 'Zendesk',
    description: 'Customer support platform — tickets, satisfaction scores, response time metrics',
    icon: '🎫',
    url: 'https://mcp.zendesk.com/api',
    command: 'npx @zendesk/mcp',
    tools: 20,
  },
  {
    id: 'search-console',
    name: 'Google Search Console',
    description: 'SEO & search performance — keyword rankings, impressions, clicks, CTR analytics',
    icon: '🌐',
    url: 'https://mcp.googleapis.com/searchconsole/v1',
    command: 'npx @search-console/mcp',
    tools: 8,
  },
  {
    id: 'github',
    name: 'GitHub',
    description: 'Full GitHub API — issues, PRs, Actions CI/CD, code scanning, Dependabot, discussions, notifications, Copilot agent bridge, 20 tool sets',
    icon: '🐙',
    url: 'https://api.githubcopilot.com/mcp/',
    command: 'docker run -i --rm -e GITHUB_PERSONAL_ACCESS_TOKEN ghcr.io/github/github-mcp-server',
    tools: 150,
    repo: 'github/github-mcp-server',
  },
  {
    id: 'vercel',
    name: 'Vercel',
    description: 'Deployment lifecycle — list, promote, rollback, env vars, log streaming, project & domain management',
    icon: '▲',
    url: 'https://vercel.com/docs/agent-resources/vercel-mcp',
    command: 'npx -y @vercel/mcp-adapter',
    tools: 18,
  },
];

export function McpSystem() {
  const [config, setConfig] = React.useState<McpConfig | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState<'servers' | 'tools' | 'permissions' | 'audit'>('servers');
  const [auditLog, setAuditLog] = React.useState<AuditEntry[]>([]);
  const [permissions, setPermissions] = React.useState<AgentPermission[]>([]);
  const [showAddModal, setShowAddModal] = React.useState(false);
  const [toolSearch, setToolSearch] = React.useState('');
  const [selectedTool, setSelectedTool] = React.useState<{ serverId: string; tool: McpServer['tools'][0] } | null>(null);
  const [auditFilter, setAuditFilter] = React.useState<'all' | 'allowed' | 'blocked'>('all');

  const fetchData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [configData, auditData, permData] = await Promise.all([
        api.mcp.config(),
        api.mcp.audit(),
        api.mcp.permissions().catch(() => ({ permissions: [] as AgentPermission[] })),
      ]);
      setConfig(configData as unknown as McpConfig);
      setAuditLog(auditData.entries as AuditEntry[]);
      setPermissions((permData as unknown as { permissions: AgentPermission[] }).permissions ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load MCP data');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { fetchData(); }, [fetchData]);

  const handleConnect = async (serverId: string) => {
    try { await api.mcp.connect(serverId); fetchData(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed to connect'); }
  };

  const handleDisconnect = async (serverId: string) => {
    try { await api.mcp.disconnect(serverId); fetchData(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed to disconnect'); }
  };

  const handleDelete = async (serverId: string) => {
    try { await api.mcp.remove(serverId); fetchData(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed to delete'); }
  };

  if (loading && !config) {
    return (
      <div className="p-6 max-w-6xl mx-auto space-y-6">
        <div className="flex items-center gap-3"><Plug className="size-6 text-indigo-500" /><h1 className="text-lg font-bold text-[var(--color-text)]">MCP Server Manager</h1></div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">{[1,2,3,4].map(i => <div key={i} className="h-24 rounded-xl bg-[var(--color-surface-secondary)]/50 animate-pulse" />)}</div>
        <Skeleton />
      </div>
    );
  }

  if (error && !config) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <AlertTriangle className="size-8 text-red-500" />
        <div className="text-sm text-red-500">{error}</div>
        <button onClick={fetchData} className="px-3 py-1.5 text-xs rounded-lg bg-[var(--color-surface-secondary)] hover:bg-[var(--color-border)] transition-colors">Retry</button>
      </div>
    );
  }

  const statusColor = (status: string) => {
    switch (status) {
      case 'connected': return 'text-emerald-500';
      case 'connecting': return 'text-amber-500';
      case 'error': return 'text-red-500';
      default: return 'text-[var(--color-muted)]';
    }
  };

  const statusIcon = (status: string) => {
    switch (status) {
      case 'connected': return <Wifi className="size-3 text-emerald-500" />;
      case 'error': return <WifiOff className="size-3 text-red-500" />;
      default: return <WifiOff className="size-3 text-[var(--color-muted)]" />;
    }
  };

  const totalTools = (config?.servers || []).reduce((sum, s) => sum + s.tools.length, 0);
  const filteredAudit = auditLog.filter(e => auditFilter === 'all' || e.result.startsWith(auditFilter === 'allowed' ? 'allowed' : 'blocked'));
  const allTools = (config?.servers || []).flatMap(s => s.tools.map(t => ({ ...t, serverId: s.id })));
  const filteredTools = toolSearch ? allTools.filter(t => t.name.toLowerCase().includes(toolSearch.toLowerCase()) || t.description.toLowerCase().includes(toolSearch.toLowerCase())) : allTools;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {showAddModal && <AddServerModal onClose={() => setShowAddModal(false)} onAdded={fetchData} />}

      {selectedTool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setSelectedTool(null)}>
          <div className="w-full max-w-lg rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 shadow-lg" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-bold text-[var(--color-text)]">{selectedTool.serverId}/{selectedTool.tool.name}</h2>
              <button onClick={() => setSelectedTool(null)} className="text-[var(--color-muted)] hover:text-[var(--color-text)]"><X className="size-4" /></button>
            </div>
            <div className="text-xs text-[var(--color-muted)] mb-3">{selectedTool.tool.description || 'No description'}</div>
            <div className="text-xs font-medium text-[var(--color-text)] mb-1">Input Schema</div>
            <pre className="text-[11px] bg-[var(--color-surface-secondary)] rounded-lg p-3 overflow-auto max-h-60 text-[var(--color-muted)]">{JSON.stringify(selectedTool.tool.inputSchema, null, 2)}</pre>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Plug className="size-6 text-indigo-500" />
          <h1 className="text-lg font-bold text-[var(--color-text)]">MCP Server Manager</h1>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowAddModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-indigo-500/10 text-indigo-600 hover:bg-indigo-500/20 transition-colors">
            <Plus className="size-3.5" /> Add Server
          </button>
          <button onClick={fetchData} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-[var(--color-surface-secondary)] hover:bg-[var(--color-border)] transition-colors">
            <RefreshCw className="size-3.5" /> Refresh
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div className="text-xs text-[var(--color-muted)]">Servers</div>
          <div className="text-2xl font-bold mt-1">{config?.servers.length || 0}</div>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div className="text-xs text-[var(--color-muted)]">Connected</div>
          <div className="text-2xl font-bold mt-1 text-emerald-500">{config?.servers.filter(s => s.status === 'connected').length || 0}</div>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div className="text-xs text-[var(--color-muted)]">Tools</div>
          <div className="text-2xl font-bold mt-1">{totalTools}</div>
        </div>
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
          <div className="text-xs text-[var(--color-muted)]">Errors</div>
          <div className="text-2xl font-bold mt-1 text-red-500">{config?.servers.filter(s => s.status === 'error').length || 0}</div>
        </div>
      </div>

      <div className="flex items-center gap-1 border-b border-[var(--color-border)]">
        {(['servers', 'tools', 'permissions', 'audit'] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)} className={`px-4 py-2 text-xs font-medium transition-colors border-b-2 -mb-px ${activeTab === tab ? 'border-indigo-500 text-indigo-500' : 'border-transparent text-[var(--color-muted)] hover:text-[var(--color-text)]'}`}>
            {tab === 'servers' && <><Server className="size-3.5 inline mr-1" />Servers ({config?.servers.length || 0})</>}
            {tab === 'tools' && <><PlugZap className="size-3.5 inline mr-1" />Tools ({totalTools})</>}
            {tab === 'permissions' && <><Shield className="size-3.5 inline mr-1" />Permissions ({permissions.length})</>}
            {tab === 'audit' && <><Activity className="size-3.5 inline mr-1" />Audit ({auditLog.length})</>}
          </button>
        ))}
      </div>

      {activeTab === 'servers' && (
        <div className="space-y-6">

          {/* ─── Quick Add Demo Servers ───────────────────── */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[var(--color-text)]">Quick Add Demo Servers</h2>
              <span className="text-[10px] text-[var(--color-muted)] bg-[var(--color-surface-secondary)] px-2 py-0.5 rounded-full">Pre-configured</span>
            </div>
            <p className="text-xs text-[var(--color-muted)]">One-click add pre-configured MCP server entries. Update the URL and add your API key after adding.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {DEMO_SERVERS.map(demo => {
                const alreadyAdded = config?.servers.some(s => s.id === demo.id);
                return (
                  <div key={demo.id} className={`rounded-xl border p-4 ${alreadyAdded ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-[var(--color-border)] bg-[var(--color-surface)]'} hover:bg-[var(--color-surface-secondary)] transition-colors`}>
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-lg">{demo.icon}</span>
                        <div>
                          <div className="text-sm font-medium text-[var(--color-text)]">{demo.name}</div>
                          <div className="text-[10px] text-[var(--color-muted)] font-mono">{demo.tools} tools</div>
                        </div>
                      </div>
                      {alreadyAdded ? (
                        <span className="text-[10px] text-emerald-500 font-medium">Added</span>
                      ) : (
                        <button
                          onClick={async () => {
                            try {
                              await api.mcp.add({
                                id: demo.id,
                                transport: { type: 'streamable-http', url: demo.url, timeoutMs: 30000, retryCount: 3 },
                                status: 'disconnected', enabled: true,
                                serverInfo: { name: demo.name, version: '1.0.0' },
                                tools: [], resources: [], prompts: [],
                              });
                              fetchData();
                            } catch (e) { setError(e instanceof Error ? e.message : 'Failed to add demo server'); }
                          }}
                          className="px-2.5 py-1 text-[10px] rounded-lg bg-indigo-500/10 text-indigo-600 hover:bg-indigo-500/20 transition-colors font-medium">
                          Quick Add
                        </button>
                      )}
                    </div>
                    <div className="text-xs text-[var(--color-muted)] mt-2 line-clamp-2">{demo.description}</div>
                    <div className="text-[10px] text-[var(--color-muted)] mt-2 font-mono truncate">{demo.url}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ─── Configured Servers ──────────────────────────── */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--color-text)]">Configured Servers ({(config?.servers || []).length})</h2>
              <button onClick={() => setShowAddModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-indigo-500/10 text-indigo-600 hover:bg-indigo-500/20 transition-colors">
                <Plus className="size-3.5" /> Add Server
              </button>
            </div>
            {(config?.servers || []).length === 0 ? (
              <div className="text-center py-12 text-[var(--color-muted)]">
                <Plug className="size-10 mx-auto mb-3 opacity-40" />
                <div className="text-sm font-medium">No MCP servers configured</div>
                <div className="text-xs mt-1">Add one from the demo gallery above or click "Add Server" to configure your own.</div>
              </div>
            ) : (
              config?.servers.map(server => (
                <div key={server.id} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        {statusIcon(server.status)}
                        <span className="font-medium text-sm text-[var(--color-text)]">{server.serverInfo?.name || server.id}</span>
                        {server.serverInfo && (
                          <span className="text-[10px] text-[var(--color-muted)]">v{server.serverInfo.version}</span>
                        )}
                        <span className={`text-[10px] font-medium ${statusColor(server.status)}`}>{server.status}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[var(--color-muted)] mt-1">
                        <span className="bg-[var(--color-surface-secondary)] px-1.5 py-0.5 rounded text-[10px]">{server.transport.type}</span>
                        {server.transport.url && <span className="truncate max-w-[200px]">{server.transport.url}</span>}
                        {!server.transport.url && server.transport.command && <span className="truncate max-w-[200px]">{server.transport.command}</span>}
                        {server.lastSeen && <span className="flex items-center gap-1"><Clock className="size-3" />{relativeTime(server.lastSeen)}</span>}
                      </div>
                      <div className="flex gap-3 text-[10px] text-[var(--color-muted)] mt-1">
                        <span>Tools: {server.tools.length}</span>
                        <span>Resources: {server.resources.length}</span>
                        <span>Prompts: {server.prompts.length}</span>
                      </div>
                      {server.error && <div className="text-xs text-red-500 mt-1 flex items-center gap-1"><AlertTriangle className="size-3" />{server.error}</div>}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {server.status !== 'connected' ? (
                        <button onClick={() => handleConnect(server.id)} className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 transition-colors">
                          <Play className="size-3" /> Connect
                        </button>
                      ) : (
                        <button onClick={() => handleDisconnect(server.id)} className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 transition-colors">
                          <Square className="size-3" /> Disconnect
                        </button>
                      )}
                      <button onClick={() => handleDelete(server.id)} className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-red-500/10 text-red-600 hover:bg-red-500/20 transition-colors" title="Delete server">
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  </div>
                  {server.tools.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[var(--color-border)] pt-3">
                      {server.tools.slice(0, 12).map(tool => (
                        <button key={tool.name} onClick={() => setSelectedTool({ serverId: server.id, tool })} className="px-2 py-0.5 text-[10px] rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 transition-colors" title={tool.description}>
                          {tool.name}
                        </button>
                      ))}
                      {server.tools.length > 12 && <span className="px-2 py-0.5 text-[10px] text-[var(--color-muted)]">+{server.tools.length - 12} more</span>}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

        </div>
      )}

      {activeTab === 'tools' && (
        <div className="space-y-3">
          {totalTools > 0 && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-[var(--color-muted)]" />
              <input value={toolSearch} onChange={e => setToolSearch(e.target.value)} placeholder="Search tools..." className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] outline-none focus:border-indigo-500" />
            </div>
          )}
          {filteredTools.length === 0 ? (
            <div className="text-center py-12 text-[var(--color-muted)] text-sm">
              {toolSearch ? 'No tools match your search.' : 'No tools discovered. Connect to MCP servers first.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredTools.map(tool => (
                <button key={`${(tool as any).serverId}-${tool.name}`} onClick={() => setSelectedTool({ serverId: (tool as any).serverId, tool })} className="text-left rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 hover:bg-[var(--color-surface-secondary)] transition-colors">
                  <div className="flex items-center gap-2">
                    <PlugZap className="size-3.5 text-indigo-500 shrink-0" />
                    <span className="text-sm font-medium text-[var(--color-text)]">{tool.name}</span>
                    <span className="text-[10px] text-[var(--color-muted)] bg-[var(--color-surface-secondary)] px-1.5 py-0.5 rounded ml-auto">{(tool as any).serverId}</span>
                  </div>
                  {tool.description && <div className="text-xs text-[var(--color-muted)] mt-0.5 line-clamp-2">{tool.description}</div>}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'permissions' && (
        <div className="space-y-3">
          {permissions.length === 0 ? (
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 text-center text-sm text-[var(--color-muted)]">
              <Shield className="size-8 mx-auto mb-2 opacity-40" />
              <div>No agent permissions configured.</div>
              <div className="text-xs mt-1">Agent permissions are set automatically when agents call MCP tools. Configure them from the Governance system.</div>
            </div>
          ) : (
            permissions.map(perm => (
              <div key={perm.agentId} className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Shield className="size-4 text-indigo-500" />
                    <span className="text-sm font-medium text-[var(--color-text)]">{perm.agentId}</span>
                  </div>
                  <span className="text-[10px] text-[var(--color-muted)]">{perm.maxCallsPerMinute} calls/min</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {perm.allowedTools.length > 0 && <span className="text-[10px] text-[var(--color-muted)] w-full">Allowed: {perm.allowedTools.join(', ') || 'none'}</span>}
                  {perm.blockedTools.length > 0 && <span className="text-[10px] text-red-500 w-full">Blocked: {perm.blockedTools.join(', ') || 'none'}</span>}
                  {perm.allowedServers.length > 0 && <span className="text-[10px] text-emerald-600 dark:text-emerald-400 w-full">Servers: {perm.allowedServers.join(', ')}</span>}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            {(['all', 'allowed', 'blocked'] as const).map(f => (
              <button key={f} onClick={() => setAuditFilter(f)} className={`px-3 py-1 text-xs rounded-lg transition-colors ${auditFilter === f ? 'bg-[var(--color-surface-secondary)] text-[var(--color-text)] font-medium' : 'text-[var(--color-muted)] hover:text-[var(--color-text)]'}`}>{f === 'all' ? 'All' : f === 'allowed' ? 'Allowed' : 'Blocked'}</button>
            ))}
          </div>
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]">
            {filteredAudit.length === 0 ? (
              <div className="text-center py-12 text-[var(--color-muted)] text-sm">No audit entries yet.</div>
            ) : (
              <div className="divide-y divide-[var(--color-border)] max-h-96 overflow-y-auto">
                {filteredAudit.slice(0, 100).map(entry => (
                  <div key={entry.id} className="p-3 text-xs">
                    <div className="flex items-center gap-2">
                      <span className={`font-medium ${entry.result === 'allowed' ? 'text-emerald-500' : 'text-red-500'}`}>{entry.result}</span>
                      <span className="text-[var(--color-text)]">{entry.serverId}/{entry.toolName}</span>
                      {entry.agentId && <span className="text-[var(--color-muted)]">by {entry.agentId}</span>}
                      <span className="text-[var(--color-muted)] ml-auto flex items-center gap-1"><Clock className="size-3" />{relativeTime(entry.timestamp)} ({entry.durationMs}ms)</span>
                    </div>
                    {entry.error && <div className="text-red-500 mt-0.5">{entry.error}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
