import { useState, useEffect } from 'react';
import { RefreshCw, Clock } from 'lucide-react';
import { api } from '../../api/client';
import type { UniversalEvent } from '../../../server/contract/types';

export function EventLogTab({ appId }: { appId: string }) {
  const [events, setEvents] = useState<UniversalEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.contract.getEvents(appId);
      setEvents(res.events);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [appId]);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h5 className="text-xs font-medium text-[#1c1917] dark:text-[#f0ece6]">Event History</h5>
        <button onClick={load} className="btn-ghost p-1 rounded hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-colors">
          <RefreshCw className={`size-3.5 text-[#8a8075] ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && <p className="text-xs text-red-500">{error}</p>}

      {!loading && events.length === 0 && (
        <p className="text-xs text-[#8a8075] dark:text-[#87807a] py-4 text-center">No events received yet.</p>
      )}

      <div className="space-y-1.5 max-h-96 overflow-y-auto">
        {events.map(evt => (
          <div key={evt.id} className="flex items-start gap-3 p-2 rounded-lg bg-[#f8f6f2]/50 dark:bg-[#141210]/50">
            <span className="size-2 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-[#1c1917] dark:text-[#f0ece6]">{evt.type}</span>
                <span className="text-[10px] text-[#b0a9a0] dark:text-[#5e5a56]">{evt.originalType !== evt.type ? `(from ${evt.originalType})` : ''}</span>
              </div>
              <p className="text-xs text-[#8a8075] dark:text-[#87807a] mt-0.5 truncate max-w-md">
                {JSON.stringify(evt.payload).slice(0, 200)}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0 text-[10px] text-[#b0a9a0] dark:text-[#5e5a56]">
              <Clock className="size-3" />
              {new Date(evt.timestamp).toLocaleTimeString()}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
