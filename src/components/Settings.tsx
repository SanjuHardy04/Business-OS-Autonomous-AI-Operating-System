import * as React from 'react';
import {
  Settings as SettingsIcon, Key, Bot, Bell, Download, Building2,
  RefreshCw, Globe, Database, Briefcase, Shield, HardDrive, Clock,
  ExternalLink, Trash2, CheckCircle, AlertCircle, XCircle, FileJson,
} from 'lucide-react';
import { useOrg } from '../context/OrgContext';
import { api } from '../api/client';

interface ProviderStatus {
  anthropic: boolean;
  openai: boolean;
  gemini: boolean;
}

interface SystemStatus {
  activeProvider: string;
  activeProviderConfigured: boolean;
  anyKeysConfigured: boolean;
  configuredProviders: string[];
  dataDir: string;
  dataSize: string;
  totalAgents: number;
  activeAgents: number;
  offlineAgents: number;
  settings: GeneralSettings;
}

interface GeneralSettings {
  businessName: string;
  businessType: string;
  activeProduct: string;
  notifyApprovals: boolean;
  notifyErrors: boolean;
  notifySecurity: boolean;
  backupEnabled: boolean;
  backupFrequency: string;
  backupRetention: number;
  storageBackend: string;
}

interface BackupFile {
  name: string;
  size: string;
  date: string;
}

interface HealthCheck {
  status: string;
  checks: Record<string, { ok: boolean; detail: string }>;
}

const defaultSettings: GeneralSettings = {
  businessName: 'My Business',
  businessType: 'SaaS',
  activeProduct: 'My Product',
  notifyApprovals: true,
  notifyErrors: true,
  notifySecurity: true,
  backupEnabled: false,
  backupFrequency: 'daily',
  backupRetention: 7,
  storageBackend: 'memory',
};

interface SettingsPageProps {
  onConfigChange?: () => void | Promise<void>;
}

export function SettingsPage({ onConfigChange }: SettingsPageProps) {
  const { currentOrg, switchOrg, organizations } = useOrg();
  const [showCreateOrg, setShowCreateOrg] = React.useState(false);
  const [newOrgName, setNewOrgName] = React.useState('');
  const [newOrgSlug, setNewOrgSlug] = React.useState('');

  // API Keys
  const [apiKeyAnthropic, setApiKeyAnthropic] = React.useState('');
  const [apiKeyOpenAI, setApiKeyOpenAI] = React.useState('');
  const [apiKeyGemini, setApiKeyGemini] = React.useState('');
  const [showApiKeys, setShowApiKeys] = React.useState(false);
  const [providerStatus, setProviderStatus] = React.useState<ProviderStatus>({ anthropic: false, openai: false, gemini: false });
  const [keysSaveMsg, setKeysSaveMsg] = React.useState('');

  // Defaults
  const [defaultModel, setDefaultModel] = React.useState('claude-sonnet-4');
  const [defaultBudget, setDefaultBudget] = React.useState(25);
  const [defaultAutonomy, setDefaultAutonomy] = React.useState(5);
  const [activeProvider, setActiveProvider] = React.useState('anthropic');
  const [saveMsg, setSaveMsg] = React.useState('');

  // General Settings
  const [settings, setSettings] = React.useState<GeneralSettings>(defaultSettings);
  const [settingsMsg, setSettingsMsg] = React.useState('');

  // System Status
  const [sysStatus, setSysStatus] = React.useState<SystemStatus | null>(null);

  // Health
  const [health, setHealth] = React.useState<HealthCheck | null>(null);
  const [showHealth, setShowHealth] = React.useState(false);

  // Export
  const [exporting, setExporting] = React.useState(false);

  // Restart
  const [restarting, setRestarting] = React.useState(false);

  // Backup list
  const [backups, setBackups] = React.useState<BackupFile[]>([]);
  const [showBackups, setShowBackups] = React.useState(false);
  const [backupRunning, setBackupRunning] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  async function notifyChange() {
    await onConfigChange?.();
  }

  React.useEffect(() => {
    loadAll();
  }, []);

  async function loadAll() {
    try {
      setLoadError(null);
      const [keysData, defaultsData, statusData] = await Promise.all([
        api.config.keys(),
        api.config.defaults(),
        api.config.status(),
      ]);
      setProviderStatus(keysData.status);
      setDefaultModel(String(defaultsData.defaultModel || 'claude-sonnet-4'));
      setDefaultBudget(Number(defaultsData.defaultBudget ?? 25));
      setDefaultAutonomy(Number(defaultsData.autonomyLevel ?? 5));
      setActiveProvider(statusData.activeProvider || 'anthropic');
      setSysStatus({
        ...statusData,
        settings: statusData.settings as unknown as GeneralSettings,
      });
      setSettings({ ...defaultSettings, ...(statusData.settings as unknown as GeneralSettings) });
    } catch {
      setLoadError('Could not load settings. Is the server running?');
    }
  }

  // ─── API Keys ──────────────────────────────────────────────

  async function handleSaveKeys() {
    setKeysSaveMsg('');
    try {
      const promises = [];
      if (apiKeyAnthropic) promises.push(api.config.saveKey('anthropic', apiKeyAnthropic));
      if (apiKeyOpenAI) promises.push(api.config.saveKey('openai', apiKeyOpenAI));
      if (apiKeyGemini) promises.push(api.config.saveKey('gemini', apiKeyGemini));
      if (promises.length === 0) { setKeysSaveMsg('Enter at least one key'); return; }
      const results = await Promise.all(promises);
      const keysData = await api.config.keys();
      setProviderStatus(keysData.status);
      const activated = results.reduce((sum, r) => sum + (r.agentsActivated || 0), 0);
      setKeysSaveMsg(activated > 0 ? `Keys saved · ${activated} agent(s) activated` : 'Keys saved');
      setApiKeyAnthropic('');
      setApiKeyOpenAI('');
      setApiKeyGemini('');
      await notifyChange();
      setTimeout(() => setKeysSaveMsg(''), 4000);
    } catch { setKeysSaveMsg('Failed to save keys'); }
  }

  async function handleDeleteKey(provider: string) {
    await api.config.deleteKey(provider);
    const data = await api.config.keys();
    setProviderStatus(data.status as ProviderStatus);
    setKeysSaveMsg(`${provider} removed`);
    await notifyChange();
    setTimeout(() => setKeysSaveMsg(''), 3000);
  }

  // ─── Defaults ─────────────────────────────────────────────

  async function handleSaveDefaults() {
    try {
      await api.config.saveDefaults({ activeProvider, defaultModel, defaultBudget, autonomyLevel: defaultAutonomy });
      setSaveMsg('Defaults saved');
      await notifyChange();
      setTimeout(() => setSaveMsg(''), 3000);
    } catch { setSaveMsg('Failed'); }
  }

  // ─── General Settings ─────────────────────────────────────

  async function handleSaveSettings() {
    try {
      await api.config.saveSettings(settings as unknown as Record<string, unknown>);
      setSettingsMsg('Settings saved');
      await notifyChange();
      setTimeout(() => setSettingsMsg(''), 3000);
    } catch { setSettingsMsg('Failed'); }
  }

  function updateSetting<K extends keyof GeneralSettings>(key: K, value: GeneralSettings[K]) {
    setSettings(prev => ({ ...prev, [key]: value }));
  }

  // ─── Export ───────────────────────────────────────────────

  async function handleExport() {
    setExporting(true);
    try {
      const data = await api.config.export();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `business-os-export-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {}
    setExporting(false);
  }

  async function handleRestart() {
    setRestarting(true);
    try {
      await api.config.restartAgents();
      await notifyChange();
    } catch {}
    setRestarting(false);
  }

  async function handleHealth() {
    try {
      setHealth(await api.config.health());
      setShowHealth(true);
    } catch {}
  }

  async function handleBackupNow() {
    setBackupRunning(true);
    try {
      await api.config.backupRun();
      await loadBackups();
    } catch {}
    setBackupRunning(false);
  }

  async function loadBackups() {
    try {
      const data = await api.config.backupList();
      setBackups(data.backups || []);
    } catch {}
  }

  async function toggleBackups() {
    if (showBackups) { setShowBackups(false); return; }
    await loadBackups();
    setShowBackups(true);
  }

  // ─── Org ──────────────────────────────────────────────────

  const handleCreateOrg = async () => {
    if (!newOrgName || !newOrgSlug) return;
    try {
      const org = await api.orgs.create({ name: newOrgName, slug: newOrgSlug } as any);
      switchOrg(org.id);
      setShowCreateOrg(false);
      setNewOrgName('');
      setNewOrgSlug('');
    } catch {}
  };

  // ─── Render Helpers ───────────────────────────────────────

  function StatusDot(ok: boolean) {
    return ok
      ? <span className="text-emerald-500 dark:text-emerald-400"><CheckCircle className="size-3 inline" /></span>
      : <span className="text-amber-500 dark:text-amber-400"><AlertCircle className="size-3 inline" /></span>;
  }

  function card(title: string, icon: React.ReactNode, children: React.ReactNode) {
    return (
      <div className="glass-card rounded-xl p-4 border border-[#e8e4de] dark:border-[#2a2724] space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">
          {icon}
          {title}
        </div>
        {children}
      </div>
    );
  }

  // ─── Render ───────────────────────────────────────────────

  return (
    <div className="space-y-5 pt-2 select-none pb-10 max-w-3xl mx-auto">

      {/* Header */}
      <div className="border-b border-[#e8e4de] dark:border-[#2a2724] pb-3">
        <h2 className="text-xl font-semibold text-[#1c1917] dark:text-[#f0ece6] tracking-tight flex items-center gap-2">
          <SettingsIcon className="size-5" /> Command Center
        </h2>
        <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mt-1">All settings in one place. Change anything, instantly.</p>
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/20 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
          {loadError}
        </div>
      )}

      {/* 🩺 System Status */}
      {sysStatus && card('System Status', <Shield className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />,
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <span className="text-[#8a8075] dark:text-[#87807a]">Data Directory</span>
            <p className="text-[#1c1917] dark:text-[#f0ece6] font-mono truncate">{sysStatus.dataDir.replace('/home/', '~/')}</p>
          </div>
          <div>
            <span className="text-[#8a8075] dark:text-[#87807a]">Size</span>
            <p className="text-[#1c1917] dark:text-[#f0ece6]">{sysStatus.dataSize}</p>
          </div>
          <div>
            <span className="text-[#8a8075] dark:text-[#87807a]">AI Provider</span>
            <p className="text-[#1c1917] dark:text-[#f0ece6] capitalize">{sysStatus.activeProvider} {sysStatus.activeProviderConfigured ? '✅' : '⚪'}</p>
          </div>
          <div>
            <span className="text-[#8a8075] dark:text-[#87807a]">Agents</span>
            <p className="text-[#1c1917] dark:text-[#f0ece6]">{sysStatus.activeAgents} active / {sysStatus.offlineAgents} offline</p>
          </div>
        </div>
      )}

      {/* 🔑 API Keys */}
      {card('AI Provider Keys', <Key className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />,
        <>
          <div className="flex items-center gap-2 text-xs">
            {providerStatus.anthropic ? <span className="text-emerald-600 dark:text-emerald-400">✅ Anthropic</span> : <span className="text-[#8a8075] dark:text-[#87807a]">⚪ Anthropic</span>}
            {providerStatus.openai ? <span className="text-emerald-600 dark:text-emerald-400">✅ OpenAI</span> : <span className="text-[#8a8075] dark:text-[#87807a]">⚪ OpenAI</span>}
            {providerStatus.gemini ? <span className="text-emerald-600 dark:text-emerald-400">✅ Google</span> : <span className="text-[#8a8075] dark:text-[#87807a]">⚪ Google</span>}
          </div>
          <div className="space-y-3 pt-1">
            <KeyInputRow label="Anthropic (Claude)" placeholder="sk-ant-..." value={apiKeyAnthropic} onChange={setApiKeyAnthropic} configured={providerStatus.anthropic} onRemove={() => handleDeleteKey('anthropic')} />
            <KeyInputRow label="OpenAI (GPT)" placeholder="sk-proj-..." value={apiKeyOpenAI} onChange={setApiKeyOpenAI} configured={providerStatus.openai} onRemove={() => handleDeleteKey('openai')} />
            <KeyInputRow label="Google (Gemini)" placeholder="AIza..." value={apiKeyGemini} onChange={setApiKeyGemini} configured={providerStatus.gemini} onRemove={() => handleDeleteKey('gemini')} />
            <div className="flex items-center gap-3">
              <button onClick={handleSaveKeys} className="px-3 py-1.5 text-xs bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90">Save Keys</button>
              {keysSaveMsg && <span className="text-xs text-emerald-600 dark:text-emerald-400">{keysSaveMsg}</span>}
            </div>
          </div>
        </>
      )}

      {/* 🤖 Default Agent Config */}
      {card('Default Agent Configuration', <Bot className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />,
        <>
          <div className="grid sm:grid-cols-3 gap-3 text-xs">
            <SelectField label="Active Provider" value={activeProvider} onChange={setActiveProvider}
              options={[['anthropic', 'Anthropic (Claude)'], ['openai', 'OpenAI (GPT)'], ['gemini', 'Google (Gemini)']]} />
            <SelectField label="Default Model" value={defaultModel} onChange={setDefaultModel}
              options={[
                ['claude-opus-4', 'Claude Opus 4'], ['claude-sonnet-4', 'Claude Sonnet 4'], ['claude-haiku-4', 'Claude Haiku 4'],
                ['gpt-4o', 'GPT-4o'], ['gpt-o3', 'OpenAI o3'], ['gemini-pro', 'Gemini 2.5 Pro'], ['gemini-flash', 'Gemini 2.0 Flash'],
              ]} />
            <div>
              <label className="text-[#8a8075] dark:text-[#87807a]">Daily Budget ($)</label>
              <input type="number" value={defaultBudget} onChange={e => setDefaultBudget(Number(e.target.value))}
                className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500" />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <label className="text-[#8a8075] dark:text-[#87807a] text-xs">Autonomy Level (1-10)</label>
              <div className="flex items-center gap-2 mt-1">
                <input type="range" min="1" max="10" value={defaultAutonomy} onChange={e => setDefaultAutonomy(Number(e.target.value))}
                  className="flex-1 accent-emerald-600 dark:accent-emerald-400" />
                <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 w-4">{defaultAutonomy}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={handleSaveDefaults} className="px-3 py-1.5 text-xs bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90">Save Defaults</button>
            {saveMsg && <span className="text-xs text-emerald-600 dark:text-emerald-400">{saveMsg}</span>}
          </div>
        </>
      )}

      {/* 💼 Business Info */}
      {card('Business Info', <Briefcase className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />,
        <>
          <div className="grid sm:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="text-[#8a8075] dark:text-[#87807a]">Business Name</label>
              <input type="text" value={settings.businessName} onChange={e => updateSetting('businessName', e.target.value)}
                className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500" />
            </div>
            <SelectField label="Business Type" value={settings.businessType} onChange={v => updateSetting('businessType', v)}
              options={[['SaaS', 'SaaS'], ['E-commerce', 'E-commerce'], ['Agency', 'Agency'], ['Consulting', 'Consulting'], ['Education', 'Education'], ['Healthcare', 'Healthcare'], ['Other', 'Other']]} />
            <div>
              <label className="text-[#8a8075] dark:text-[#87807a]">Active Product</label>
              <input type="text" value={settings.activeProduct} onChange={e => updateSetting('activeProduct', e.target.value)}
                className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500" />
            </div>
          </div>
          <p className="text-[10px] text-[#8a8075] dark:text-[#87807a]">The AI uses this info to give better answers about your business.</p>
          <div className="flex items-center gap-3">
            <button onClick={handleSaveSettings} className="px-3 py-1.5 text-xs bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90">Save Business Info</button>
            {settingsMsg && <span className="text-xs text-emerald-600 dark:text-emerald-400">{settingsMsg}</span>}
          </div>
        </>
      )}

      {/* 🔔 Notifications */}
      {card('Notifications', <Bell className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />,
        <>
          <div className="space-y-2 text-xs">
            <ToggleRow label="Approval Requests" checked={settings.notifyApprovals} onChange={v => updateSetting('notifyApprovals', v)} />
            <ToggleRow label="Agent Errors & Warnings" checked={settings.notifyErrors} onChange={v => updateSetting('notifyErrors', v)} />
            <ToggleRow label="Security Alerts" checked={settings.notifySecurity} onChange={v => updateSetting('notifySecurity', v)} />
          </div>
          <div className="flex items-center gap-3 pt-1">
            <button onClick={handleSaveSettings} className="px-3 py-1.5 text-xs bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90">Save Notifications</button>
          </div>
        </>
      )}

      {/* 💾 Data & Storage */}
      {card('Data & Storage', <Database className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />,
        <>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div>
              <span className="text-[#8a8075] dark:text-[#87807a]">Directory</span>
              <p className="text-[#1c1917] dark:text-[#f0ece6] font-mono text-[11px]">{sysStatus?.dataDir || '~/.business-os/'}</p>
            </div>
            <div>
              <span className="text-[#8a8075] dark:text-[#87807a]">Disk Usage</span>
              <p className="text-[#1c1917] dark:text-[#f0ece6]">{sysStatus?.dataSize || '—'}</p>
            </div>
          </div>
          <SelectField label="Storage Backend" value={settings.storageBackend} onChange={v => updateSetting('storageBackend', v)}
            options={[['memory', 'In-Memory (fast, resets on restart)'], ['sqlite', 'SQLite (persistent, recommended)'], ['supabase', 'Supabase (cloud DB)']]} />
          <div className="flex items-center gap-2 pt-1">
            <button onClick={handleSaveSettings} className="px-3 py-1.5 text-xs bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90">Save Storage</button>
          </div>
        </>
      )}

      {/* 🔄 Backup */}
      {card('Backup', <HardDrive className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />,
        <>
          <ToggleRow label="Enable Automatic Backups" checked={settings.backupEnabled} onChange={v => updateSetting('backupEnabled', v)} />
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <SelectField label="Frequency" value={settings.backupFrequency} onChange={v => updateSetting('backupFrequency', v)}
              options={[['daily', 'Daily'], ['weekly', 'Weekly'], ['manual', 'Manual only']]} />
            <div>
              <label className="text-[#8a8075] dark:text-[#87807a]">Keep Last (backups)</label>
              <input type="number" min="1" max="90" value={settings.backupRetention} onChange={e => updateSetting('backupRetention', Number(e.target.value))}
                className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500" />
            </div>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button onClick={handleSaveSettings} className="px-3 py-1.5 text-xs bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90">Save Backup Config</button>
            <button onClick={handleBackupNow} disabled={backupRunning} className="px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all flex items-center gap-1.5">
              <Clock className="size-3" /> {backupRunning ? 'Backing up...' : 'Backup Now'}
            </button>
            <button onClick={toggleBackups} className="px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
              {showBackups ? 'Hide Backups' : `View Backups (${backups.length})`}
            </button>
          </div>
          {showBackups && backups.length > 0 && (
            <div className="max-h-40 overflow-y-auto space-y-1 pt-1">
              {backups.map(b => (
                <div key={b.name} className="flex items-center justify-between text-[11px] bg-[#f8f6f2] dark:bg-[#141210] px-2 py-1 rounded">
                  <span className="text-[#1c1917] dark:text-[#f0ece6] font-mono truncate">{b.name}</span>
                  <span className="text-[#8a8075] dark:text-[#87807a] whitespace-nowrap ml-2">{b.size} · {new Date(b.date).toLocaleDateString()}</span>
                </div>
              ))}
            </div>
          )}
          {showBackups && backups.length === 0 && (
            <p className="text-xs text-[#8a8075] dark:text-[#87807a]">No backups yet. Click "Backup Now" to create one.</p>
          )}
        </>
      )}

      {/* 🏢 Organization */}
      {card('Organization', <Building2 className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />,
        <>
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div><span className="text-[#8a8075] dark:text-[#87807a]">Name</span><p className="text-[#1c1917] dark:text-[#f0ece6] font-medium">{currentOrg?.name || '-'}</p></div>
            <div><span className="text-[#8a8075] dark:text-[#87807a]">Slug</span><p className="text-[#1c1917] dark:text-[#f0ece6] font-medium font-mono">{currentOrg?.slug || '-'}</p></div>
          </div>
          {organizations.length > 1 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {organizations.map(org => (
                <button key={org.id} onClick={() => switchOrg(org.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs border transition-all ${org.id === currentOrg?.id ? 'border-emerald-500 dark:border-emerald-400 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 font-medium' : 'border-[#e8e4de] dark:border-[#2a2724] text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210]'}`}>{org.name}</button>
              ))}
            </div>
          )}
          <button onClick={() => setShowCreateOrg(true)} className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline">+ Create Organization</button>
          {showCreateOrg && (
            <div className="flex items-center gap-2 mt-2">
              <input type="text" placeholder="Org name" value={newOrgName} onChange={e => { setNewOrgName(e.target.value); setNewOrgSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')); }}
                className="flex-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500" />
              <input type="text" placeholder="slug" value={newOrgSlug} onChange={e => setNewOrgSlug(e.target.value)}
                className="w-28 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-1.5 text-xs font-mono text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500" />
              <button onClick={handleCreateOrg} className="px-3 py-1.5 text-xs bg-emerald-600 dark:bg-emerald-400 text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90">Create</button>
              <button onClick={() => setShowCreateOrg(false)} className="px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a]">Cancel</button>
            </div>
          )}
        </>
      )}

      {/* ⚡ Quick Actions */}
      {card('Quick Actions', <RefreshCw className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />,
        <div className="flex flex-wrap gap-2">
          <button onClick={handleExport} disabled={exporting}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
            <Download className="size-3" /> {exporting ? 'Exporting...' : 'Export All Data'}
          </button>
          <button onClick={handleRestart} disabled={restarting}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
            <RefreshCw className="size-3" /> {restarting ? 'Restarting...' : 'Restart All Agents'}
          </button>
          <button onClick={handleHealth}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
            <Globe className="size-3" /> System Health Check
          </button>
        </div>
      )}

      {/* Health Check Results */}
      {showHealth && health && (
        <div className="glass-card rounded-xl p-4 border border-[#e8e4de] dark:border-[#2a2724] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">
              <Globe className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
              Health Check Results
            </div>
            <span className={`text-xs font-medium px-2 py-0.5 rounded ${health.status === 'healthy' ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' : health.status === 'setup' ? 'bg-sky-100 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300' : 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'}`}>
              {health.status === 'healthy' ? '✅ All Good' : health.status === 'setup' ? 'ℹ️ Setup Needed' : '⚠️ Degraded'}
            </span>
          </div>
          <div className="space-y-1.5 text-xs">
            {(Object.entries(health.checks) as [string, { ok: boolean; detail: string }][]).map(([key, check]) => (
              <div key={key} className="flex items-center gap-2">
                {StatusDot(check.ok)}
                <span className="text-[#8a8075] dark:text-[#87807a] capitalize">{key.replace(/([A-Z])/g, ' $1').trim()}:</span>
                <span className="text-[#1c1917] dark:text-[#f0ece6]">{check.detail}</span>
              </div>
            ))}
          </div>
          <button onClick={() => setShowHealth(false)} className="text-xs text-[#57534e] dark:text-[#a8a09a] hover:underline">Close</button>
        </div>
      )}

    </div>
  );
}

// ─── Sub-components ──────────────────────────────────────────

function KeyInputRow({ label, placeholder, value, onChange, configured, onRemove }: {
  label: string; placeholder: string; value: string; onChange: (v: string) => void; configured: boolean; onRemove: () => void;
}) {
  return (
    <div>
      <label className="text-[10px] font-medium text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">{label}</label>
      <div className="flex gap-2">
        <input type="password" placeholder={configured ? '✅ Key set (type to change)' : placeholder} value={value} onChange={e => onChange(e.target.value)}
          className="flex-1 mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500 font-mono" />
        {configured && <button onClick={onRemove} className="mt-1 px-2 py-1 text-xs border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950">Remove</button>}
      </div>
    </div>
  );
}

function SelectField({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: [string, string][];
}) {
  return (
    <div>
      <label className="text-[#8a8075] dark:text-[#87807a] text-xs">{label}</label>
      <select value={value} onChange={e => onChange(e.target.value)}
        className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500">
        {options.map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}
      </select>
    </div>
  );
}

function ToggleRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-3 cursor-pointer">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}
        className="accent-emerald-600 dark:accent-emerald-400" />
      <span className="text-[#1c1917] dark:text-[#f0ece6]">{label}</span>
    </label>
  );
}
