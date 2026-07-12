import { useState, useEffect } from 'react';
import { AppWindow, RefreshCw, Plus, AlertCircle, Terminal, History, Key, Settings } from 'lucide-react';
import { api } from '../../api/client';
import type { AppRegistration, UniversalEvent, Command, DlqEntry } from '../../../server/contract/types';
import { RegisterAppModal } from './RegisterAppModal';
import { DlqPanel } from './DlqPanel';
import { CommandCenterTab } from './CommandCenterTab';
import { EventLogTab } from './EventLogTab';
import { ApiKeysTab } from './ApiKeysTab';
import { AppSettingsPanel } from './AppSettingsPanel';

interface AppWithDetail extends AppRegistration {
  detailTab?: 'events' | 'commands' | 'keys' | 'settings';
}

export function AppsPage() {
  const [apps, setApps] = useState<AppRegistration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showRegister, setShowRegister] = useState(false);
  const [selectedApp, setSelectedApp] = useState<string | null>(null);
  const [events, setEvents] = useState<UniversalEvent[]>([]);
  const [commands, setCommands] = useState<Command[]>([]);
  const [dlqEntries, setDlqEntries] = useState<DlqEntry[]>([]);
  const [detailTab, setDetailTab] = useState<'events' | 'commands' | 'keys' | 'settings'>('events');

  async function loadApps() {
    setLoading(true);
    setError(null);
    try {
      const res = await api.contract.list();
      setApps(res.apps);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadDlq() {
    try {
      const res = await api.contract.dlq(false);
      setDlqEntries(res.entries);
    } catch {}
  }

  useEffect(() => { loadApps(); loadDlq(); }, []);

  async function handleDelete(id: string) {
    try {
      await api.contract.delete(id);
      setApps(prev => prev.filter(a => a.id !== id));
      if (selectedApp === id) setSelectedApp(null);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function handleStatusToggle(app: AppRegistration) {
    const newStatus = app.status === 'active' ? 'paused' : 'active';
    try {
      const updated = await api.contract.updateStatus(app.id, newStatus);
      setApps(prev => prev.map(a => a.id === app.id ? updated : a));
    } catch (e: any) {
      setError(e.message);
    }
  }

  function openDetail(app: AppRegistration, tab: 'events' | 'commands' | 'keys' | 'settings') {
    setSelectedApp(app.id);
    setDetailTab(tab);
  }

  const selected = apps.find(a => a.id === selectedApp);

  return (
    <div className="space-y-4">
      {/* ─── Header ─────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-[#1c1917] dark:text-[#f0ece6] flex items-center gap-2">
            <AppWindow className="size-4" />
            Connected Apps
          </h3>
          <p className="text-xs text-[#8a8075] dark:text-[#87807a] mt-0.5">
            Register SaaS apps to stream events into {import.meta.env.VITE_APP_NAME || 'AethOS'} and receive commands.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={loadApps} className="btn-ghost p-2 rounded-lg hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-colors">
            <RefreshCw className={`size-4 text-[#8a8075] ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button onClick={() => setShowRegister(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg
              bg-emerald-600 hover:bg-emerald-700 text-white transition-colors">
            <Plus className="size-3.5" />
            Register App
          </button>
        </div>
      </div>

      {/* ─── DLQ Warning ────────────────────────────────── */}
      {dlqEntries.length > 0 && (
        <div className="flex items-center gap-2 p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-lg">
          <AlertCircle className="size-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="text-xs text-amber-800 dark:text-amber-200">
            {dlqEntries.length} command{dlqEntries.length !== 1 ? 's' : ''} in the dead letter queue.
          </span>
        </div>
      )}

      {/* ─── Error ──────────────────────────────────────── */}
      {error && (
        <div className="p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 rounded-lg">
          <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
        </div>
      )}

      {/* ─── Loading ────────────────────────────────────── */}
      {loading && apps.length === 0 && (
        <div className="text-center py-12">
          <p className="text-xs text-[#8a8075] dark:text-[#87807a]">Loading apps...</p>
        </div>
      )}

      {/* ─── App List / Detail Layout ───────────────────── */}
      <div className="grid grid-cols-1 gap-4">
        {!selectedApp && apps.length === 0 && !loading && (
          <div className="text-center py-12 border-2 border-dashed border-[#e8e4de] dark:border-[#2a2724] rounded-xl">
            <AppWindow className="size-8 text-[#d4cfc9] dark:text-[#3a3734] mx-auto mb-3" />
            <p className="text-sm text-[#8a8075] dark:text-[#87807a]">No apps registered yet.</p>
            <p className="text-xs text-[#b0a9a0] dark:text-[#5e5a56] mt-1">
              Register your first SaaS app to start streaming business events.
            </p>
          </div>
        )}

        {!selectedApp && apps.map(app => (
          <AppCard
            key={app.id}
            app={app}
            onDelete={() => handleDelete(app.id)}
            onToggleStatus={() => handleStatusToggle(app)}
            onViewEvents={() => openDetail(app, 'events')}
            onViewCommands={() => openDetail(app, 'commands')}
            onViewKeys={() => openDetail(app, 'keys')}
            onViewSettings={() => openDetail(app, 'settings')}
          />
        ))}

        {/* ─── App Detail View ──────────────────────────── */}
        {selected && (
          <div className="bg-white dark:bg-[#0f0e0c] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h4 className="text-sm font-semibold text-[#1c1917] dark:text-[#f0ece6]">{selected.name}</h4>
                <p className="text-xs text-[#8a8075] dark:text-[#87807a]">{selected.id}</p>
              </div>
              <button onClick={() => setSelectedApp(null)}
                className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline">
                &larr; Back to apps
              </button>
            </div>

            <div className="flex gap-2 mb-4 border-b border-[#e8e4de] dark:border-[#2a2724] pb-3">
              <button
                onClick={() => setDetailTab('events')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${detailTab === 'events' ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300' : 'text-[#8a8075] hover:text-[#1c1917] dark:hover:text-[#f0ece6]'}`}>
                <History className="size-3.5" />
                Events
              </button>
              <button
                onClick={() => setDetailTab('commands')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${detailTab === 'commands' ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300' : 'text-[#8a8075] hover:text-[#1c1917] dark:hover:text-[#f0ece6]'}`}>
                <Terminal className="size-3.5" />
                Commands
              </button>
              <button
                onClick={() => setDetailTab('keys')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${detailTab === 'keys' ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300' : 'text-[#8a8075] hover:text-[#1c1917] dark:hover:text-[#f0ece6]'}`}>
                <Key className="size-3.5" />
                API Keys
              </button>
              <button
                onClick={() => setDetailTab('settings')}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${detailTab === 'settings' ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300' : 'text-[#8a8075] hover:text-[#1c1917] dark:hover:text-[#f0ece6]'}`}>
                <Settings className="size-3.5" />
                Settings
              </button>
            </div>

            {detailTab === 'events' && <EventLogTab appId={selected.id} />}
            {detailTab === 'commands' && <CommandCenterTab app={selected} />}
            {detailTab === 'keys' && <ApiKeysTab app={selected} />}
            {detailTab === 'settings' && <AppSettingsPanel app={selected} onUpdate={(updated) => setApps(prev => prev.map(a => a.id === updated.id ? updated : a))} />}
          </div>
        )}
      </div>

      {/* ─── Register Modal ─────────────────────────────── */}
      {showRegister && (
        <RegisterAppModal
          onClose={() => setShowRegister(false)}
          onRegistered={(app) => {
            setApps(prev => [...prev, app]);
            setShowRegister(false);
          }}
        />
      )}
    </div>
  );
}

function AppCard({ app, onDelete, onToggleStatus, onViewEvents, onViewCommands, onViewKeys, onViewSettings }: {
  app: AppRegistration;
  onDelete: () => void;
  onToggleStatus: () => void;
  onViewEvents: () => void;
  onViewCommands: () => void;
  onViewKeys: () => void;
  onViewSettings: () => void;
}) {
  const statusColor = app.status === 'active' ? 'bg-emerald-500' : app.status === 'paused' ? 'bg-amber-500' : 'bg-red-500';

  return (
    <div className="bg-white dark:bg-[#0f0e0c] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl p-4">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="size-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 flex items-center justify-center shrink-0">
            <AppWindow className="size-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-[#1c1917] dark:text-[#f0ece6] truncate">{app.name}</h4>
            <p className="text-xs text-[#8a8075] dark:text-[#87807a] truncate">{app.id}</p>
            <p className="text-xs text-[#b0a9a0] dark:text-[#5e5a56] truncate max-w-[300px]">{app.appUrl}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className={`inline-block size-2 rounded-full ${statusColor}`} title={app.status} />
          <span className="text-xs text-[#8a8075] dark:text-[#87807a] capitalize">{app.status}</span>
        </div>
      </div>

      <div className="flex items-center gap-3 mt-3 pt-3 border-t border-[#f0eeea] dark:border-[#1c1a18]">
        <span className="text-xs text-[#8a8075] dark:text-[#87807a]">
          {app.eventCount ?? 0} events
        </span>
        <span className="text-xs text-[#8a8075] dark:text-[#87807a]">
          {app.manifest.events.length} event types
        </span>
        <span className="text-xs text-[#8a8075] dark:text-[#87807a]">
          {app.manifest.commands.length} commands
        </span>

        <div className="ml-auto flex gap-1">
          <button onClick={onViewEvents} className="btn-ghost p-1.5 rounded-lg hover:bg-[#f8f6f2] dark:hover:bg-[#141210] text-[#8a8075] hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors" title="Events">
            <History className="size-3.5" />
          </button>
          <button onClick={onViewCommands} className="btn-ghost p-1.5 rounded-lg hover:bg-[#f8f6f2] dark:hover:bg-[#141210] text-[#8a8075] hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors" title="Commands">
            <Terminal className="size-3.5" />
          </button>
          <button onClick={onViewKeys} className="btn-ghost p-1.5 rounded-lg hover:bg-[#f8f6f2] dark:hover:bg-[#141210] text-[#8a8075] hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors" title="API Keys">
            <Key className="size-3.5" />
          </button>
          <button onClick={onViewSettings} className="btn-ghost p-1.5 rounded-lg hover:bg-[#f8f6f2] dark:hover:bg-[#141210] text-[#8a8075] hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors" title="Settings">
            <Settings className="size-3.5" />
          </button>
          <button onClick={onToggleStatus} className="btn-ghost p-1.5 rounded-lg hover:bg-[#f8f6f2] dark:hover:bg-[#141210] text-[#8a8075] hover:text-amber-600 dark:hover:text-amber-400 transition-colors" title={app.status === 'active' ? 'Pause' : 'Activate'}>
            <RefreshCw className="size-3.5" />
          </button>
          <button onClick={onDelete} className="btn-ghost p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/20 text-[#8a8075] hover:text-red-600 dark:hover:text-red-400 transition-colors" title="Unregister">
            <AlertCircle className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
