import { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../api/client';
import type { AppRegistration } from '../../../server/contract/types';

const ALL_EVENT_TYPES = [
  'payment.succeeded', 'payment.failed', 'payment.refunded',
  'user.signed_up', 'user.cancelled', 'user.upgraded', 'user.downgraded',
  'subscription.created', 'subscription.cancelled', 'subscription.updated',
  'thread.created', 'thread.deleted',
  'app.health_check', 'app.error',
] as const;

const ALL_COMMAND_TYPES = [
  'update_price', 'update_feature', 'send_broadcast',
  'run_ab_test', 'modify_plan', 'toggle_feature',
] as const;

export function RegisterAppModal({ onClose, onRegistered }: {
  onClose: () => void;
  onRegistered: (app: AppRegistration) => void;
}) {
  const [name, setName] = useState('');
  const [appUrl, setAppUrl] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>([]);
  const [selectedCommands, setSelectedCommands] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !appUrl.trim() || selectedEvents.length === 0) {
      setError('Name, URL, and at least one event type are required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const app = await api.contract.register({
        name: name.trim(),
        appUrl: appUrl.trim(),
        manifest: { events: selectedEvents as any, commands: selectedCommands as any },
      });
      onRegistered(app);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  function toggleEvent(type: string) {
    setSelectedEvents(prev => prev.includes(type) ? prev.filter(t => t !== type) : [...prev, type]);
  }

  function toggleCommand(type: string) {
    setSelectedCommands(prev => prev.includes(type) ? prev.filter(t => t !== type) : [...prev, type]);
  }

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-40" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        <div className="bg-white dark:bg-[#0f0e0c] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between p-4 border-b border-[#e8e4de] dark:border-[#2a2724]">
            <h3 className="text-sm font-semibold text-[#1c1917] dark:text-[#f0ece6]">Register New App</h3>
            <button onClick={onClose} className="p-1 rounded-lg hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-colors">
              <X className="size-4 text-[#8a8075]" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#1c1917] dark:text-[#f0ece6] mb-1">App Name</label>
              <input
                value={name} onChange={e => setName(e.target.value)}
                placeholder="My SaaS App"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#0f0e0c] text-[#1c1917] dark:text-[#f0ece6] placeholder-[#b0a9a0] dark:placeholder-[#5e5a56] focus:outline-none focus:ring-1 focus:ring-emerald-500" />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1c1917] dark:text-[#f0ece6] mb-1">App URL</label>
              <input
                value={appUrl} onChange={e => setAppUrl(e.target.value)}
                placeholder="https://myapp.com"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#0f0e0c] text-[#1c1917] dark:text-[#f0ece6] placeholder-[#b0a9a0] dark:placeholder-[#5e5a56] focus:outline-none focus:ring-1 focus:ring-emerald-500" />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1c1917] dark:text-[#f0ece6] mb-1">Event Types</label>
              <div className="flex flex-wrap gap-1.5">
                {ALL_EVENT_TYPES.map(type => (
                  <button key={type} type="button" onClick={() => toggleEvent(type)}
                    className={`px-2 py-1 text-xs rounded-full border transition-all ${
                      selectedEvents.includes(type)
                        ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                        : 'border-[#e8e4de] dark:border-[#2a2724] text-[#8a8075] hover:border-emerald-300'
                    }`}>
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1c1917] dark:text-[#f0ece6] mb-1">Command Types <span className="text-[#b0a9a0] dark:text-[#5e5a56]">(optional)</span></label>
              <div className="flex flex-wrap gap-1.5">
                {ALL_COMMAND_TYPES.map(type => (
                  <button key={type} type="button" onClick={() => toggleCommand(type)}
                    className={`px-2 py-1 text-xs rounded-full border transition-all ${
                      selectedCommands.includes(type)
                        ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
                        : 'border-[#e8e4de] dark:border-[#2a2724] text-[#8a8075] hover:border-amber-300'
                    }`}>
                    {type}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 rounded-lg">
                <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={onClose}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-[#e8e4de] dark:border-[#2a2724] text-[#1c1917] dark:text-[#f0ece6] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-colors">
                Cancel
              </button>
              <button type="submit" disabled={submitting}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white transition-colors">
                {submitting ? 'Registering...' : 'Register App'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
