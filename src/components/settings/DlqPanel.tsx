import { useState, useEffect } from 'react';
import { RefreshCw, RotateCcw, CheckCircle, Skull } from 'lucide-react';
import { api } from '../../api/client';
import type { DlqEntry } from '../../../server/contract/types';

export function DlqPanel() {
  const [entries, setEntries] = useState<DlqEntry[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await api.contract.dlq(false);
      setEntries(res.entries);
    } catch {} finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function handleResolve(id: string) {
    await api.contract.resolveDlq(id);
    setEntries(prev => prev.filter(e => e.id !== id));
  }

  async function handleRetry(id: string) {
    await api.contract.retryDlq(id);
    setEntries(prev => prev.filter(e => e.id !== id));
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h5 className="text-xs font-medium text-[#1c1917] dark:text-[#f0ece6] flex items-center gap-1.5">
          <Skull className="size-3.5 text-amber-500" />
          Dead Letter Queue
        </h5>
        <button onClick={load} className="btn-ghost p-1 rounded hover:bg-[#f8f6f2] dark:hover:bg-[#141210]">
          <RefreshCw className={`size-3.5 text-[#8a8075] ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {entries.length === 0 && (
        <p className="text-xs text-[#8a8075] dark:text-[#87807a] py-3 text-center">No unresolved DLQ entries.</p>
      )}

      <div className="space-y-1.5 max-h-60 overflow-y-auto">
        {entries.map(entry => (
          <div key={entry.id} className="flex items-center gap-2 p-2 rounded-lg bg-red-50/50 dark:bg-red-950/10 border border-red-100 dark:border-red-900/30">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-[#1c1917] dark:text-[#f0ece6]">{entry.command.command}</span>
                <span className="text-[10px] text-[#b0a9a0] dark:text-[#5e5a56]">App: {entry.command.appId}</span>
              </div>
              <p className="text-[10px] text-red-500 mt-0.5 truncate">{entry.lastError}</p>
            </div>
            <div className="flex gap-1 shrink-0">
              <button onClick={() => handleRetry(entry.id)}
                className="p-1 rounded hover:bg-amber-50 dark:hover:bg-amber-950/20 text-amber-600 transition-colors" title="Retry">
                <RotateCcw className="size-3" />
              </button>
              <button onClick={() => handleResolve(entry.id)}
                className="p-1 rounded hover:bg-emerald-50 dark:hover:bg-emerald-950/20 text-emerald-600 transition-colors" title="Resolve">
                <CheckCircle className="size-3" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
