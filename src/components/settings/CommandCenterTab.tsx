import { useState } from 'react';
import { Terminal, Send, Clock, CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import { api } from '../../api/client';
import type { AppRegistration } from '../../../server/contract/types';

const COMMANDS = [
  { value: 'update_price', label: 'Update Price' },
  { value: 'update_feature', label: 'Update Feature' },
  { value: 'send_broadcast', label: 'Send Broadcast' },
  { value: 'run_ab_test', label: 'Run A/B Test' },
  { value: 'modify_plan', label: 'Modify Plan' },
  { value: 'toggle_feature', label: 'Toggle Feature' },
] as const;

const STATUS_ICONS: Record<string, typeof CheckCircle> = {
  acknowledged: CheckCircle,
  dispatched: Send,
  pending: Clock,
  failed: XCircle,
  cancelled: AlertCircle,
};

export function CommandCenterTab({ app }: { app: AppRegistration }) {
  const [command, setCommand] = useState('');
  const [params, setParams] = useState('{}');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [commands, setCommands] = useState<any[]>([]);
  const [loadingCommands, setLoadingCommands] = useState(false);

  async function handleSend() {
    if (!command) return;
    setSending(true);
    setError(null);
    setResult(null);
    let parsedParams: Record<string, unknown> = {};
    try {
      parsedParams = JSON.parse(params);
    } catch {
      setError('Invalid JSON in params field.');
      setSending(false);
      return;
    }
    try {
      const res = await api.contract.dispatchCommand(app.id, command, parsedParams);
      setResult(res);
      loadCommands();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  }

  async function loadCommands() {
    setLoadingCommands(true);
    try {
      const res = await api.contract.getCommands(app.id);
      setCommands(res.commands);
    } catch {} finally {
      setLoadingCommands(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* ─── Send Command ────────────────────────── */}
      <div className="space-y-3">
        <h5 className="text-xs font-medium text-[#1c1917] dark:text-[#f0ece6]">Send Command</h5>

        <div className="flex flex-wrap gap-1.5">
          {COMMANDS.filter(c => app.manifest.commands.includes(c.value as any)).map(cmd => (
            <button key={cmd.value} onClick={() => setCommand(cmd.value)}
              className={`px-2 py-1 text-xs rounded-full border transition-all ${
                command === cmd.value
                  ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                  : 'border-[#e8e4de] dark:border-[#2a2724] text-[#8a8075] hover:border-emerald-300'
              }`}>
              {cmd.label}
            </button>
          ))}
        </div>

        {app.manifest.commands.length === 0 && (
          <p className="text-xs text-[#8a8075] dark:text-[#87807a]">This app does not support any commands.</p>
        )}

        {command && (
          <div>
            <label className="block text-xs text-[#8a8075] dark:text-[#87807a] mb-1">Params (JSON)</label>
            <textarea
              value={params} onChange={e => setParams(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#0f0e0c] text-[#1c1917] dark:text-[#f0ece6] font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500" />
          </div>
        )}

        {command && (
          <button onClick={handleSend} disabled={sending}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white transition-colors">
            <Send className="size-3.5" />
            {sending ? 'Sending...' : 'Send Command'}
          </button>
        )}

        {error && (
          <div className="p-2 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 rounded-lg">
            <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
          </div>
        )}

        {result && (
          <div className="p-2 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 rounded-lg">
            <p className="text-xs text-emerald-700 dark:text-emerald-300">
              {result.ok ? 'Command dispatched successfully.' : 'Command delivery failed.'}
            </p>
          </div>
        )}
      </div>

      {/* ─── Recent Commands ─────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h5 className="text-xs font-medium text-[#1c1917] dark:text-[#f0ece6]">Recent Commands</h5>
          <button onClick={loadCommands} className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline">
            Refresh
          </button>
        </div>

        <div className="space-y-1">
          {commands.map((cmd: any) => {
            const StatusIcon = STATUS_ICONS[cmd.status] || Clock;
            const statusColor = cmd.status === 'acknowledged' ? 'text-emerald-500' : cmd.status === 'failed' ? 'text-red-500' : 'text-amber-500';
            return (
              <div key={cmd.id} className="flex items-center gap-2 p-2 rounded-lg bg-[#f8f6f2]/50 dark:bg-[#141210]/50">
                <StatusIcon className={`size-3.5 shrink-0 ${statusColor}`} />
                <span className="text-xs text-[#1c1917] dark:text-[#f0ece6]">{cmd.command}</span>
                <span className="text-[10px] text-[#b0a9a0] dark:text-[#5e5a56]">{new Date(cmd.issuedAt).toLocaleString()}</span>
                {cmd.lastError && <span className="text-[10px] text-red-400 ml-auto truncate max-w-[200px]">{cmd.lastError}</span>}
              </div>
            );
          })}
          {commands.length === 0 && !loadingCommands && (
            <p className="text-xs text-[#8a8075] dark:text-[#87807a] py-2 text-center">No commands yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
