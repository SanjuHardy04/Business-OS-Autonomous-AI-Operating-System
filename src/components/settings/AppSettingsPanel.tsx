import { useState } from 'react';
import type { AppRegistration } from '../../../server/contract/types';
import { api } from '../../api/client';

const ALL_EVENT_TYPES = [
  'payment.succeeded', 'payment.failed', 'payment.refunded',
  'user.signed_up', 'user.cancelled', 'user.upgraded', 'user.downgraded',
  'subscription.created', 'subscription.cancelled', 'subscription.updated',
  'thread.created', 'thread.deleted',
  'app.health_check', 'app.error',
] as const;

export function AppSettingsPanel({ app, onUpdate }: {
  app: AppRegistration;
  onUpdate: (updated: AppRegistration) => void;
}) {
  const [name, setName] = useState(app.name);
  const [appUrl, setAppUrl] = useState(app.appUrl);
  const [selectedEvents, setSelectedEvents] = useState<string[]>([...app.manifest.events]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSave() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const updated = await api.contract.update(app.id, {
        name: name.trim(),
        appUrl: appUrl.trim(),
        manifest: { events: selectedEvents as any, commands: app.manifest.commands },
      } as any);
      onUpdate(updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  function toggleEvent(type: string) {
    setSelectedEvents(prev => prev.includes(type) ? prev.filter(t => t !== type) : [...prev, type]);
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-[#1c1917] dark:text-[#f0ece6] mb-1">App Name</label>
        <input
          value={name} onChange={e => setName(e.target.value)}
          className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#0f0e0c] text-[#1c1917] dark:text-[#f0ece6] focus:outline-none focus:ring-1 focus:ring-emerald-500" />
      </div>

      <div>
        <label className="block text-xs font-medium text-[#1c1917] dark:text-[#f0ece6] mb-1">App URL</label>
        <input
          value={appUrl} onChange={e => setAppUrl(e.target.value)}
          className="w-full px-3 py-2 text-xs rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#0f0e0c] text-[#1c1917] dark:text-[#f0ece6] focus:outline-none focus:ring-1 focus:ring-emerald-500" />
      </div>

      <div>
        <label className="block text-xs font-medium text-[#1c1917] dark:text-[#f0ece6] mb-1">Subscribed Events</label>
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

      {error && (
        <div className="p-2 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 rounded-lg">
          <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
        </div>
      )}

      <button onClick={handleSave} disabled={saving}
        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white transition-colors">
        {saving ? 'Saving...' : saved ? 'Saved!' : 'Save Changes'}
      </button>
    </div>
  );
}
