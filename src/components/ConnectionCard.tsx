import * as React from 'react';
import { CheckCircle, AlertCircle, Loader2, Trash2, RefreshCw, Clock } from 'lucide-react';

interface FieldDef {
  key: string;
  label: string;
  type: 'text' | 'password' | 'url';
  placeholder: string;
}

interface ConnectionCardProps {
  type: string;
  label: string;
  icon: string;
  description: string;
  agents: string[];
  fields: FieldDef[];
  configured: boolean;
  status: 'connected' | 'error' | 'pending' | 'disabled';
  error?: string;
  displayName?: string;
  lastSync?: string;
  onSave: (config: Record<string, string>) => Promise<void>;
  onRemove: () => Promise<void>;
  onRetry?: () => Promise<void>;
}

const defaultLabel: Record<string, string> = {
  aura: 'Aura Dashboard',
  github: 'GitHub',
  vercel: 'Vercel',
  meta: 'Meta Ads',
  'google-ads': 'Google Ads',
  resend: 'Resend',
  zendesk: 'Zendesk',
  'search-console': 'Search Console',
};

function friendlyError(msg: string): string {
  if (!msg) return 'Unknown error';
  if (msg.includes('401') || msg.includes('403')) return 'API key is invalid or expired — generate a new one in your service settings.';
  if (msg.includes('429')) return 'Rate limited by the service — waiting before retrying automatically.';
  if (msg.includes('502') || msg.includes('503') || msg.includes('504')) return 'The service is temporarily unavailable (server error). Retrying automatically.';
  if (msg.includes('ENOTFOUND') || msg.includes('EAI_AGAIN') || msg.includes('DNS')) return 'Could not resolve the API hostname — check your base URL.';
  if (msg.includes('ETIMEDOUT') || msg.includes('timeout') || msg.includes('Timeout')) return 'Connection timed out — the service took too long to respond.';
  if (msg.includes('ECONNREFUSED')) return 'Connection refused — the service is not running at that address.';
  if (msg.includes('ECONNRESET')) return 'Connection was reset — the service closed the connection unexpectedly.';
  if (msg.includes('fetch') || msg.includes('NetworkError')) return 'Network error — check your internet connection.';
  if (msg.includes('ENOENT')) return 'Configuration file error — the server may be misconfigured.';
  return msg;
}

export function ConnectionCard({
  type, label, icon, description, agents, fields,
  configured, status, error, displayName: initialDisplayName, lastSync,
  onSave, onRemove, onRetry,
}: ConnectionCardProps) {
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [displayName, setDisplayName] = React.useState(initialDisplayName || '');
  const [saving, setSaving] = React.useState(false);
  const [removing, setRemoving] = React.useState(false);
  const [retrying, setRetrying] = React.useState(false);
  const [msg, setMsg] = React.useState('');
  const [dirty, setDirty] = React.useState(false);

  function setField(key: string, value: string) {
    setValues(prev => ({ ...prev, [key]: value }));
    setDirty(true);
  }

  async function handleSave() {
    setSaving(true);
    setMsg('');
    try {
      await onSave({ ...values, displayName });
      setMsg('Saved');
      setDirty(false);
      setTimeout(() => setMsg(''), 3000);
    } catch (e) {
      setMsg(e instanceof Error ? friendlyError(e.message) : 'Failed to save');
    }
    setSaving(false);
  }

  async function handleRemove() {
    if (!window.confirm(`Remove ${cardTitle} connection?`)) return;
    setRemoving(true);
    setMsg('');
    try {
      await onRemove();
      setMsg('Removed');
      setValues({});
      setDisplayName('');
      setDirty(false);
      setTimeout(() => setMsg(''), 3000);
    } catch (e) {
      setMsg(e instanceof Error ? friendlyError(e.message) : 'Failed to remove');
    }
    setRemoving(false);
  }

  async function handleRetry() {
    if (!onRetry) return;
    setRetrying(true);
    setMsg('');
    try {
      await onRetry();
      setMsg('Retrying...');
      setTimeout(() => setMsg(''), 3000);
    } catch (e) {
      setMsg(e instanceof Error ? friendlyError(e.message) : 'Retry failed');
    }
    setRetrying(false);
  }

  React.useEffect(() => {
    if (initialDisplayName) setDisplayName(initialDisplayName);
  }, [initialDisplayName]);

  const cardTitle = displayName || label;
  const statusIcon = status === 'connected' ? <CheckCircle className="size-3 text-emerald-500" />
    : status === 'error' ? <AlertCircle className="size-3 text-rose-500" />
    : status === 'pending' ? <Loader2 className="size-3 text-amber-500 animate-spin" />
    : null;

  function formatSyncTime(iso: string | undefined): string {
    if (!iso) return '';
    const diff = Date.now() - new Date(iso).getTime();
    if (diff < 60000) return 'just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return `${Math.floor(diff / 86400000)}d ago`;
  }

  return (
    <div className="glass-card rounded-xl p-4 border border-[#e8e4de] dark:border-[#2a2724] space-y-3">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <span className="text-base">{icon}</span>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">{cardTitle}</span>
              {statusIcon}
              {status === 'connected' && <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">Live</span>}
              {status === 'error' && <span className="text-[10px] text-rose-600 dark:text-rose-400 font-medium">Error</span>}
              {status === 'disabled' && <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">Not configured</span>}
            </div>
            <p className="text-[11px] text-[#8a8075] dark:text-[#87807a] mt-0.5">{description}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {lastSync && status === 'connected' && (
            <span className="text-[10px] text-[#8a8075] dark:text-[#87807a] flex items-center gap-1">
              <Clock className="size-3" /> {formatSyncTime(lastSync)}
            </span>
          )}
          {status === 'connected' && (
            <span className="text-[10px] bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-full font-medium">Synced</span>
          )}
        </div>
      </div>

      {error && status === 'error' && (
        <div className="space-y-2">
          <div className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/20 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800">
            {friendlyError(error)}
          </div>
          {onRetry && (
            <button
              onClick={handleRetry}
              disabled={retrying}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-400 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/20 transition-all"
            >
              <RefreshCw className={`size-3 ${retrying ? 'animate-spin' : ''}`} />
              {retrying ? 'Retrying...' : 'Retry Now'}
            </button>
          )}
        </div>
      )}

      {/* Rename field */}
      <div>
        <label className="text-[10px] font-medium text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">Connection Name</label>
        <input
          type="text"
          value={displayName}
          onChange={e => { setDisplayName(e.target.value); setDirty(true); }}
          placeholder={defaultLabel[type] || label}
          className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500"
        />
      </div>

      {fields.length > 0 && (
        <div className="space-y-2">
          {fields.map(f => (
            <div key={f.key}>
              <label className="text-[10px] font-medium text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">{f.label}</label>
              <input
                type={f.type}
                value={values[f.key] ?? ''}
                onChange={e => setField(f.key, e.target.value)}
                placeholder={f.placeholder}
                className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500 font-mono"
              />
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2">
        <button
          onClick={handleSave}
          disabled={saving || !dirty}
          className="px-3 py-1.5 text-xs bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
        >
          {saving ? 'Saving...' : configured ? 'Update' : 'Connect'}
        </button>
        {configured && status === 'error' && !onRetry && (
          <button
            onClick={handleRetry}
            disabled={retrying}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-400 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/20 transition-all"
          >
            <RefreshCw className={`size-3 ${retrying ? 'animate-spin' : ''}`} />
            Retry
          </button>
        )}
        {configured && (
          <button
            onClick={handleRemove}
            disabled={removing}
            className="px-2 py-1.5 text-xs border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/20 flex items-center gap-1"
          >
            <Trash2 className="size-3" /> {removing ? '...' : 'Disconnect'}
          </button>
        )}
        {msg && <span className="text-xs text-emerald-600 dark:text-emerald-400 max-w-[200px] truncate">{msg}</span>}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {agents.map(a => (
          <span key={a} className="text-[10px] px-2 py-0.5 bg-[#f8f6f2] dark:bg-[#141210] rounded-full text-[#57534e] dark:text-[#a8a09a] border border-[#e8e4de] dark:border-[#2a2724]">
            {a}
          </span>
        ))}
      </div>
    </div>
  );
}
