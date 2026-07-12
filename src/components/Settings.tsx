import * as React from 'react';
import {
  Settings as SettingsIcon, Key, Bot, Bell, Download,
  RefreshCw, Globe, Database, Briefcase, Shield, HardDrive, Clock,
  ExternalLink, Trash2, CheckCircle, AlertCircle, XCircle, FileJson,   TrendingUp, Users, AppWindow,
} from 'lucide-react';

import { api } from '../api/client';
import { ConnectionCard } from './ConnectionCard';
import { GrowthSettings } from './settings/GrowthSettings';
import { AppsPage } from './settings/AppsPage';

interface ProviderStatus {
  anthropic: boolean;
  openai: boolean;
  gemini: boolean;
  deepseek: boolean;
  zhipu: boolean;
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


  // API Keys
  const [apiKeyAnthropic, setApiKeyAnthropic] = React.useState('');
  const [apiKeyOpenAI, setApiKeyOpenAI] = React.useState('');
  const [apiKeyGemini, setApiKeyGemini] = React.useState('');
  const [apiKeyDeepSeek, setApiKeyDeepSeek] = React.useState('');
  const [apiKeyZhipu, setApiKeyZhipu] = React.useState('');
  const [showApiKeys, setShowApiKeys] = React.useState(false);
  const [providerStatus, setProviderStatus] = React.useState<ProviderStatus>({ anthropic: false, openai: false, gemini: false, deepseek: false, zhipu: false });
  const [keysSaveMsg, setKeysSaveMsg] = React.useState('');

  // Defaults
  const [defaultModel, setDefaultModel] = React.useState('claude-sonnet-5');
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

  // Backup
  const [backups, setBackups] = React.useState<BackupFile[]>([]);
  const [showBackups, setShowBackups] = React.useState(false);
  const [backupRunning, setBackupRunning] = React.useState(false);
  const [restoreRunning, setRestoreRunning] = React.useState(false);
  const [backupHealth, setBackupHealth] = React.useState<any>(null);
  const [backupScheduleEnabled, setBackupScheduleEnabled] = React.useState(false);
  const [backupIntervalMinutes, setBackupIntervalMinutes] = React.useState(60);
  const [backupRetention, setBackupRetention] = React.useState(30);
  const [backupMsg, setBackupMsg] = React.useState('');
  const [verifyResult, setVerifyResult] = React.useState<{ ok: boolean; error?: string; details?: Record<string, unknown> } | null>(null);
  const [restoreConfirm, setRestoreConfirm] = React.useState<string | null>(null);
  const [restoreReplayConfirm, setRestoreReplayConfirm] = React.useState<string | null>(null);
  const [offsiteProvider, setOffsiteProvider] = React.useState('none');
  const [offsiteBucket, setOffsiteBucket] = React.useState('');
  const [offsiteEndpoint, setOffsiteEndpoint] = React.useState('');
  const [offsiteAccessKey, setOffsiteAccessKey] = React.useState('');
  const [offsiteSecret, setOffsiteSecret] = React.useState('');
  const [offsiteConfigured, setOffsiteConfigured] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  // Connections
  const [connList, setConnList] = React.useState<{ type: string; configured: boolean; status: string; displayName?: string; lastSync?: string; error?: string }[]>([]);
  const [connMeta, setConnMeta] = React.useState<Record<string, { label: string; icon: string; description: string; agents: string[]; fields: { key: string; label: string; type: string; placeholder: string }[] }>>({});
  const [connHealth, setConnHealth] = React.useState<{ configured: number; synced: number; errored: number } | null>(null);
  const [connOffline, setConnOffline] = React.useState(false);
  const [connRetrying, setConnRetrying] = React.useState(false);

  // Custom Providers
  const [customProviders, setCustomProviders] = React.useState<{ name: string; baseUrl: string; pricing?: { input: number; output: number } }[]>([]);
  const [newProviderName, setNewProviderName] = React.useState('');
  const [newProviderBaseUrl, setNewProviderBaseUrl] = React.useState('');
  const [newProviderApiKey, setNewProviderApiKey] = React.useState('');
  const [newProviderInputPrice, setNewProviderInputPrice] = React.useState('0.15');
  const [newProviderOutputPrice, setNewProviderOutputPrice] = React.useState('0.60');
  const [providerTestResult, setProviderTestResult] = React.useState<string | null>(null);
  const [providerMsg, setProviderMsg] = React.useState('');

  // Agent Models
  const [agentList, setAgentList] = React.useState<{ id: string; name: string; model: string }[]>([]);
  const [agentModelOverrides, setAgentModelOverrides] = React.useState<Record<string, string>>({});
  const [agentModelsMsg, setAgentModelsMsg] = React.useState('');

  async function notifyChange() {
    await onConfigChange?.();
  }

  React.useEffect(() => {
    loadAll();
  }, []);

  async function loadAll() {
    try {
      setLoadError(null);
      const [keysData, defaultsData, statusData, healthData, storageData, connData] = await Promise.all([
        api.config.keys(),
        api.config.defaults(),
        api.config.status(),
        api.config.backupHealth().catch(() => null),
        api.config.backupStorage().catch(() => null),
        api.connections.list().catch(() => null),
      ]);
      if (connData) {
        setConnList(connData.connections);
        setConnMeta(connData.meta as typeof connMeta);
      }
      setProviderStatus(keysData.status as ProviderStatus);
      setDefaultModel(String(defaultsData.defaultModel || 'claude-sonnet-5'));
      setDefaultBudget(Number(defaultsData.defaultBudget ?? 25));
      setDefaultAutonomy(Number(defaultsData.autonomyLevel ?? 5));
      setActiveProvider(statusData.activeProvider || 'anthropic');
      setSysStatus({
        ...statusData,
        settings: statusData.settings as unknown as GeneralSettings,
      });
      setSettings({ ...defaultSettings, ...(statusData.settings as unknown as GeneralSettings) });

      if (healthData) {
        setBackupHealth(healthData);
        setBackupScheduleEnabled(healthData.schedule?.enabled ?? false);
        setBackupIntervalMinutes(Math.round((healthData.schedule?.intervalHours ?? 1) * 60));
        setBackupRetention(healthData.schedule?.retentionCount ?? 30);
      }
      if (storageData) {
        setOffsiteProvider(storageData.provider || 'none');
        setOffsiteBucket(storageData.bucket || '');
        setOffsiteEndpoint(storageData.endpoint || '');
        setOffsiteConfigured(storageData.configured || false);
      }

      const [providers, agentModels, agents] = await Promise.all([
        api.cost.providers().catch(() => []),
        api.cost.agentModels().catch(() => ({})),
        api.agents.list().catch(() => []),
      ]);
      setCustomProviders(providers);
      setAgentModelOverrides(agentModels);
      setAgentList(agents as { id: string; name: string; model: string }[]);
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
      if (apiKeyDeepSeek) promises.push(api.config.saveKey('deepseek', apiKeyDeepSeek));
      if (apiKeyZhipu) promises.push(api.config.saveKey('zhipu', apiKeyZhipu));
      if (promises.length === 0) { setKeysSaveMsg('Enter at least one key'); return; }
      const results = await Promise.all(promises);
      const keysData = await api.config.keys();
      setProviderStatus(keysData.status as ProviderStatus);
      const activated = results.reduce((sum, r) => sum + (r.agentsActivated || 0), 0);
      setKeysSaveMsg(activated > 0 ? `Keys saved · ${activated} agent(s) activated` : 'Keys saved');
      setApiKeyAnthropic('');
      setApiKeyOpenAI('');
      setApiKeyGemini('');
      setApiKeyDeepSeek('');
      setApiKeyZhipu('');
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
      a.download = `aethos-export-${new Date().toISOString().split('T')[0]}.json`;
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
    setBackupMsg('');
    try {
      await api.config.backupRun();
      setBackupMsg('Backup created successfully');
      await loadBackups();
      await handleRefreshHealth();
    } catch { setBackupMsg('Backup failed'); }
    setBackupRunning(false);
    setTimeout(() => setBackupMsg(''), 4000);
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

  async function handleSaveSchedule() {
    try {
      const result = await api.config.backupSaveSchedule({
        enabled: backupScheduleEnabled,
        intervalHours: backupIntervalMinutes / 60,
        retentionCount: backupRetention,
      });
      setBackupMsg('Schedule saved');
      await handleRefreshHealth();
      setTimeout(() => setBackupMsg(''), 3000);
    } catch { setBackupMsg('Failed to save schedule'); }
  }

  async function handleRefreshHealth() {
    try {
      const health = await api.config.backupHealth();
      setBackupHealth(health);
      setBackupScheduleEnabled(health.schedule?.enabled ?? false);
      setBackupIntervalMinutes(Math.round((health.schedule?.intervalHours ?? 1) * 60));
      setBackupRetention(health.schedule?.retentionCount ?? 30);
    } catch {}
  }

  async function handleVerifyBackup(name: string) {
    try {
      const result = await api.config.backupVerify(name);
      setVerifyResult(result);
      setTimeout(() => setVerifyResult(null), 8000);
    } catch { setVerifyResult({ ok: false, error: 'Verification request failed' }); }
  }

  async function handleRestoreBackup(name: string) {
    setRestoreConfirm(name);
  }

  async function handleRestoreWithReplay(name: string) {
    setRestoreReplayConfirm(name);
  }

  async function handleConfirmRestore(name: string) {
    setRestoreConfirm(null);
    setRestoreRunning(true);
    setBackupMsg('Restoring...');
    try {
      const result = await api.config.backupRestore(name);
      if (result.ok) {
        setBackupMsg(`Restored from ${name}. Pre-restore snapshot saved.`);
      } else {
        setBackupMsg(`Restore failed: ${result.error}`);
      }
      setTimeout(() => setBackupMsg(''), 8000);
    } catch { setBackupMsg('Restore request failed'); }
    finally { setRestoreRunning(false); }
  }

  async function handleConfirmRestoreWithReplay(name: string) {
    setRestoreReplayConfirm(null);
    setRestoreRunning(true);
    setBackupMsg('Restoring with replay...');
    try {
      const result = await api.config.backupRestoreWithReplay(name);
      if (result.ok) {
        setBackupMsg(`✅ ${result.message}`);
      } else {
        setBackupMsg('Restore with replay failed');
      }
      setTimeout(() => setBackupMsg(''), 10000);
    } catch { setBackupMsg('Restore with replay request failed'); }
    finally { setRestoreRunning(false); }
  }

  async function handleUploadOffsite(name: string) {
    setBackupMsg('Uploading...');
    try {
      await api.config.backupUploadOffsite(name);
      setBackupMsg(`Uploaded ${name} to offsite storage`);
      setTimeout(() => setBackupMsg(''), 4000);
    } catch { setBackupMsg('Upload failed'); }
  }

  async function handleDownloadBackup(name: string) {
    try {
      await api.config.backupDownload(name);
    } catch {
      setBackupMsg('Download failed');
    }
  }

  // ─── Connections ──────────────────────────────────────────

  async function handleConnSave(type: string, config: Record<string, string>) {
    await api.connections.save(type, config);
    await refreshConnections();
  }

  async function handleConnRemove(type: string) {
    await api.connections.remove(type);
    await refreshConnections();
  }

  // ─── Custom Providers ──────────────────────────────────

  async function handleAddProvider() {
    if (!newProviderName || !newProviderBaseUrl || !newProviderApiKey) {
      setProviderMsg('Fill in all fields');
      return;
    }
    setProviderMsg('');
    try {
      const pricing = {
        input: parseFloat(newProviderInputPrice) || 0.15,
        output: parseFloat(newProviderOutputPrice) || 0.60,
      };
      await api.cost.addProvider({
        name: newProviderName.toLowerCase().replace(/[^a-z0-9-]/g, ''),
        baseUrl: newProviderBaseUrl,
        apiKey: newProviderApiKey,
        pricing,
      });
      setProviderMsg('Provider registered successfully');
      setNewProviderName('');
      setNewProviderBaseUrl('');
      setNewProviderApiKey('');
      setNewProviderInputPrice('0.15');
      setNewProviderOutputPrice('0.60');
      const providers = await api.cost.providers();
      setCustomProviders(providers);
    } catch (err: any) {
      setProviderMsg(err.message || 'Failed to add provider');
    }
  }

  async function handleTestProvider() {
    if (!newProviderName || !newProviderBaseUrl || !newProviderApiKey) {
      setProviderMsg('Fill in all fields');
      return;
    }
    setProviderTestResult(null);
    setProviderMsg('');
    try {
      const result = await api.cost.testProvider({
        name: newProviderName,
        baseUrl: newProviderBaseUrl,
        apiKey: newProviderApiKey,
      });
      if (result.success) {
        setProviderTestResult(`✅ Connected! Response: "${result.response}"`);
      } else {
        setProviderTestResult(`❌ Failed: ${result.error}`);
      }
    } catch (err: any) {
      setProviderTestResult(`❌ Error: ${err.message}`);
    }
  }

  async function handleRemoveProvider(name: string) {
    try {
      await api.cost.removeProvider(name);
      setCustomProviders(prev => prev.filter(p => p.name !== name));
      setProviderMsg(`Removed ${name}`);
    } catch (err: any) {
      setProviderMsg(err.message || 'Failed to remove provider');
    }
  }

  // ─── Agent Models ──────────────────────────────────────

  async function handleAgentModelChange(agentId: string, model: string | null) {
    try {
      if (model) {
        await api.cost.setAgentModel(agentId, model);
        setAgentModelOverrides(prev => ({ ...prev, [agentId]: model }));
      } else {
        await api.cost.resetAgentModel(agentId);
        setAgentModelOverrides(prev => {
          const next = { ...prev };
          delete next[agentId];
          return next;
        });
      }
      setAgentModelsMsg(`Updated ${agentId}`);
    } catch (err: any) {
      setAgentModelsMsg(err.message || 'Failed to update');
    }
    setTimeout(() => setAgentModelsMsg(''), 3000);
  }

  async function refreshConnections() {
    try {
      const [list, health] = await Promise.all([
        api.connections.list(),
        api.connections.health(),
      ]);
      setConnList(list.connections);
      setConnMeta(list.meta as typeof connMeta);
      setConnHealth(health);
      setConnOffline(false);
    } catch {
      setConnOffline(true);
    }
  }

  async function handleConnRetry() {
    setConnRetrying(true);
    try {
      await api.connections.retry();
      await refreshConnections();
    } catch {}
    setConnRetrying(false);
  }

  async function handleSaveOffsite() {
    try {
      await api.config.backupSaveStorage({
        provider: offsiteProvider,
        bucket: offsiteBucket,
        endpoint: offsiteEndpoint,
        accessKeyId: offsiteAccessKey,
        secretAccessKey: offsiteSecret,
      });
      setBackupMsg('Offsite config saved');
      setOffsiteConfigured(true);
      setTimeout(() => setBackupMsg(''), 3000);
    } catch { setBackupMsg('Failed to save offsite config'); }
  }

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

  // ─── Tabs ──────────────────────────────────────────────────

  const [activeTab, setActiveTab] = React.useState('general');

  React.useEffect(() => {
    if (activeTab !== 'connections') return;
    const timer = setInterval(() => { refreshConnections(); }, 10000);
    return () => clearInterval(timer);
  }, [activeTab]);

  const tabs = [
    { id: 'general', label: 'General', icon: <Briefcase className="size-3.5" /> },
    { id: 'providers', label: 'AI Providers', icon: <Bot className="size-3.5" /> },
    { id: 'agents', label: 'Agent Models', icon: <Users className="size-3.5" /> },
    { id: 'backup', label: 'Backup', icon: <HardDrive className="size-3.5" /> },
    { id: 'growth', label: 'Growth', icon: <TrendingUp className="size-3.5" /> },
    { id: 'apps', label: 'Apps', icon: <AppWindow className="size-3.5" /> },
    { id: 'connections', label: 'Connections', icon: <Globe className="size-3.5" /> },
    { id: 'system', label: 'System', icon: <Shield className="size-3.5" /> },
  ];

  // ─── Render ───────────────────────────────────────────────

  return (
    <div className="space-y-5 pt-2 select-none pb-10">

      {/* Header */}
      <div className="border-b border-[#e8e4de] dark:border-[#2a2724] pb-3">
        <h2 className="text-xl font-semibold text-[#1c1917] dark:text-[#f0ece6] tracking-tight flex items-center gap-2">
          <SettingsIcon className="size-5" /> Command Center
        </h2>
        <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mt-1">All settings in one place. Change anything, instantly.</p>
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/20 px-4 py-3 text-xs text-rose-800 dark:text-rose-200 mb-6">
          {loadError}
        </div>
      )}

      {/* Tab Bar */}
      <div className="flex gap-1 border-b border-[#e8e4de] dark:border-[#2a2724] pb-3">
        {tabs.map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full transition-all border ${
              activeTab === tab.id
                ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 shadow-sm'
                : 'text-[#8a8075] dark:text-[#87807a] hover:text-[#1c1917] dark:hover:text-[#f0ece6] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] border-transparent'
            }`}>
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* ─── GENERAL TAB ─────────────────────────────────────── */}
      {activeTab === 'general' && (
        <div className="space-y-4">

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

        </div>
      )}

      {/* ─── AI PROVIDERS TAB ──────────────────────────────────── */}
      {activeTab === 'providers' && (
        <div className="space-y-4">

          {/* 🔑 API Keys */}
          {card('AI Provider Keys', <Key className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />,
            <>
              <div className="flex items-center gap-2 text-xs">
                {providerStatus.anthropic ? <span className="text-emerald-600 dark:text-emerald-400">✅ Anthropic</span> : <span className="text-[#8a8075] dark:text-[#87807a]">⚪ Anthropic</span>}
                {providerStatus.openai ? <span className="text-emerald-600 dark:text-emerald-400">✅ OpenAI</span> : <span className="text-[#8a8075] dark:text-[#87807a]">⚪ OpenAI</span>}
                {providerStatus.gemini ? <span className="text-emerald-600 dark:text-emerald-400">✅ Google</span> : <span className="text-[#8a8075] dark:text-[#87807a]">⚪ Google</span>}
                {providerStatus.deepseek ? <span className="text-emerald-600 dark:text-emerald-400">✅ DeepSeek</span> : <span className="text-[#8a8075] dark:text-[#87807a]">⚪ DeepSeek</span>}
                {providerStatus.zhipu ? <span className="text-emerald-600 dark:text-emerald-400">✅ Zhipu AI</span> : <span className="text-[#8a8075] dark:text-[#87807a]">⚪ Zhipu AI</span>}
              </div>
              <div className="space-y-3 pt-1">
                <KeyInputRow label="Anthropic (Claude)" placeholder="sk-ant-..." value={apiKeyAnthropic} onChange={setApiKeyAnthropic} configured={providerStatus.anthropic} onRemove={() => handleDeleteKey('anthropic')} />
                <KeyInputRow label="OpenAI (GPT)" placeholder="sk-proj-..." value={apiKeyOpenAI} onChange={setApiKeyOpenAI} configured={providerStatus.openai} onRemove={() => handleDeleteKey('openai')} />
                <KeyInputRow label="Google (Gemini)" placeholder="AIza..." value={apiKeyGemini} onChange={setApiKeyGemini} configured={providerStatus.gemini} onRemove={() => handleDeleteKey('gemini')} />
                <KeyInputRow label="DeepSeek" placeholder="sk-..." value={apiKeyDeepSeek} onChange={setApiKeyDeepSeek} configured={providerStatus.deepseek} onRemove={() => handleDeleteKey('deepseek')} />
                <KeyInputRow label="Zhipu AI (GLM)" placeholder="your api key" value={apiKeyZhipu} onChange={setApiKeyZhipu} configured={providerStatus.zhipu} onRemove={() => handleDeleteKey('zhipu')} />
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
                  options={[['anthropic', 'Anthropic (Claude)'], ['openai', 'OpenAI (GPT)'], ['gemini', 'Google (Gemini)'], ['deepseek', 'DeepSeek'], ['zhipu', 'Zhipu AI (GLM)']]} />
                <SelectField label="Default Model" value={defaultModel} onChange={setDefaultModel}
                  options={[
                    ['claude-sonnet-5', 'Claude Sonnet 5'], ['claude-haiku-4-5', 'Claude Haiku 4.5'], ['claude-fable-5', 'Claude Fable 5'], ['claude-opus-4-8', 'Claude Opus 4.8'],
                    ['gpt-5.4', 'GPT-5.4'], ['gpt-5.4-mini', 'GPT-5.4 Mini'], ['gpt-5.4-nano', 'GPT-5.4 Nano'], ['o3', 'o3'], ['o4-mini', 'o4-mini'], ['gpt-4.1', 'GPT-4.1'],
                    ['gemini-3.5-flash', 'Gemini 3.5 Flash'], ['gemini-3.1-pro', 'Gemini 3.1 Pro'], ['gemini-2.5-flash', 'Gemini 2.5 Flash'],
                    ['deepseek-v4-flash', 'DeepSeek V4 Flash'], ['deepseek-v4-pro', 'DeepSeek V4 Pro'],
                    ['glm-5.2', 'GLM 5.2'], ['glm-4.7-flashx', 'GLM 4.7 FlashX'],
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

          {/* 🧩 Custom Providers */}
          {card('Custom Providers', <Globe className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />,
            <>
              <p className="text-[10px] text-[#8a8075] dark:text-[#87807a]">Add any OpenAI-compatible provider at runtime. No code changes needed.</p>
              <div className="grid sm:grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="text-[10px] text-[#8a8075] dark:text-[#87807a]">Name</label>
                  <input type="text" placeholder="e.g. deepseek" value={newProviderName} onChange={e => setNewProviderName(e.target.value)}
                    className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500" />
                </div>
                <div>
                  <label className="text-[10px] text-[#8a8075] dark:text-[#87807a]">Base URL</label>
                  <input type="text" placeholder="https://api.deepseek.com/v1" value={newProviderBaseUrl} onChange={e => setNewProviderBaseUrl(e.target.value)}
                    className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500" />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[10px] text-[#8a8075] dark:text-[#87807a]">API Key</label>
                  <input type="password" placeholder="sk-..." value={newProviderApiKey} onChange={e => setNewProviderApiKey(e.target.value)}
                    className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500 font-mono" />
                </div>
                <div>
                  <label className="text-[10px] text-[#8a8075] dark:text-[#87807a]">Input $/1M tokens</label>
                  <input type="number" step="0.01" min="0" value={newProviderInputPrice} onChange={e => setNewProviderInputPrice(e.target.value)}
                    className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500" />
                </div>
                <div>
                  <label className="text-[10px] text-[#8a8075] dark:text-[#87807a]">Output $/1M tokens</label>
                  <input type="number" step="0.01" min="0" value={newProviderOutputPrice} onChange={e => setNewProviderOutputPrice(e.target.value)}
                    className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={handleAddProvider}
                  className="px-3 py-1.5 text-xs bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90">Add Provider</button>
                <button onClick={handleTestProvider}
                  className="px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] text-[#1c1917] dark:text-[#f0ece6] rounded-lg hover:bg-[#f8f6f2] dark:hover:bg-[#141210]">Test Connection</button>
                {providerMsg && <span className="text-xs text-emerald-600 dark:text-emerald-400">{providerMsg}</span>}
              </div>
              {providerTestResult && <p className="text-xs text-emerald-600 dark:text-emerald-400">{providerTestResult}</p>}
              {customProviders.length > 0 && (
                <div className="border-t border-[#e8e4de] dark:border-[#2a2724] pt-3 space-y-1.5">
                  <p className="text-[10px] text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">Registered Providers</p>
                  {customProviders.map(p => (
                    <div key={p.name} className="flex items-center justify-between text-xs bg-[#f8f6f2] dark:bg-[#141210] rounded-lg px-3 py-2">
                      <div>
                        <span className="text-[#1c1917] dark:text-[#f0ece6] font-medium">{p.name}</span>
                        <span className="text-[#8a8075] dark:text-[#87807a] ml-2 truncate max-w-[300px] inline-block align-middle">{p.baseUrl}</span>
                        {p.pricing && <span className="text-[#8a8075] dark:text-[#87807a] ml-2">${p.pricing.input}/${p.pricing.output}/1M</span>}
                      </div>
                      <button onClick={() => handleRemoveProvider(p.name)}
                        className="text-rose-500 hover:underline text-[11px]">Remove</button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

        </div>
      )}

      {/* ─── AGENT MODELS TAB ──────────────────────────────────── */}
      {activeTab === 'agents' && (
        <div className="space-y-4">
          {agentList.length === 0 ? (
            <div className="text-center py-8 text-xs text-[#8a8075] dark:text-[#87807a]">
              No agents found. Create agents first to assign specific models.
            </div>
          ) : (
            agentList.map(agent => {
              const override = agentModelOverrides[agent.id] || '';
              return (
                <div key={agent.id} className="glass-card rounded-xl p-4 border border-[#e8e4de] dark:border-[#2a2724] space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">
                      <Bot className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
                      {agent.name || agent.id}
                      <span className="text-[10px] text-[#8a8075] dark:text-[#87807a] font-mono">{agent.id}</span>
                    </div>
                    {override && (
                      <span className="text-[10px] bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-full font-medium">Custom</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <div className="flex-1">
                      <label className="text-[#8a8075] dark:text-[#87807a]">Model</label>
                      <select value={override} onChange={e => handleAgentModelChange(agent.id, e.target.value || null)}
                        className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500">
                        <option value="">Use route default</option>
                        <optgroup label="Claude">
                          <option value="claude-fable-5">Claude Fable 5</option>
                          <option value="claude-opus-4-8">Claude Opus 4.8</option>
                          <option value="claude-sonnet-5">Claude Sonnet 5</option>
                          <option value="claude-haiku-4-5">Claude Haiku 4.5</option>
                        </optgroup>
                        <optgroup label="OpenAI">
                          <option value="gpt-5.4">GPT-5.4</option>
                          <option value="gpt-5.4-mini">GPT-5.4 Mini</option>
                          <option value="gpt-5.4-nano">GPT-5.4 Nano</option>
                          <option value="gpt-4.1">GPT-4.1</option>
                          <option value="o3">o3</option>
                          <option value="o4-mini">o4-mini</option>
                        </optgroup>
                        <optgroup label="Google">
                          <option value="gemini-3.5-flash">Gemini 3.5 Flash</option>
                          <option value="gemini-3.1-pro">Gemini 3.1 Pro</option>
                          <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
                          <option value="gemini-2.5-flash-lite">Gemini 2.5 Flash Lite</option>
                        </optgroup>
                        <optgroup label="DeepSeek">
                          <option value="deepseek-v4-flash">DeepSeek V4 Flash</option>
                          <option value="deepseek-v4-pro">DeepSeek V4 Pro</option>
                        </optgroup>
                        <optgroup label="Zhipu AI">
                          <option value="glm-5.2">GLM 5.2</option>
                          <option value="glm-4.7-flashx">GLM 4.7 FlashX</option>
                          <option value="glm-4.7-flash">GLM 4.7 Flash (Free)</option>
                        </optgroup>
                        {customProviders.length > 0 && (
                          <optgroup label="Custom">
                            {customProviders.map(p => (
                              <option key={p.name} value={`${p.name}-default`}>{p.name} (default model)</option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>
                    {override && (
                      <button onClick={() => handleAgentModelChange(agent.id, null)}
                        className="mt-5 px-2 py-1 text-xs border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950">Reset</button>
                    )}
                  </div>
                </div>
              );
            })
          )}
          {agentModelsMsg && <p className="text-xs text-emerald-600 dark:text-emerald-400">{agentModelsMsg}</p>}
        </div>
      )}

      {/* ─── BACKUP TAB ────────────────────────────────────────── */}
      {activeTab === 'backup' && (
        <div className="space-y-4">

          {card('Backup & Disaster Recovery', <HardDrive className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />,
            <>
              {/* Health Status */}
              {backupHealth && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-[#f8f6f2] dark:bg-[#141210] p-2.5 rounded-lg">
                  <div>
                    <span className="text-[#8a8075] dark:text-[#87807a]">Status</span>
                    <p className={`font-medium ${backupHealth.healthy ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                      {backupHealth.healthy ? '✅ Active' : '⚠️ No backups'}
                    </p>
                  </div>
                  <div>
                    <span className="text-[#8a8075] dark:text-[#87807a]">Total</span>
                    <p className="text-[#1c1917] dark:text-[#f0ece6]">{backupHealth.totalBackups} backups</p>
                  </div>
                  <div>
                    <span className="text-[#8a8075] dark:text-[#87807a]">Total Size</span>
                    <p className="text-[#1c1917] dark:text-[#f0ece6]">{backupHealth.totalSize}</p>
                  </div>
                  <div>
                    <span className="text-[#8a8075] dark:text-[#87807a]">Encryption</span>
                    <p className="text-emerald-600 dark:text-emerald-400 font-medium">🔐 AES-256-GCM</p>
                  </div>
                  {backupHealth.lastBackup && (
                    <div className="col-span-2">
                      <span className="text-[#8a8075] dark:text-[#87807a]">Last Backup</span>
                      <p className="text-[#1c1917] dark:text-[#f0ece6]">{new Date(backupHealth.lastBackup).toLocaleString()}</p>
                    </div>
                  )}
                  {backupHealth.schedule?.nextRun && (
                    <div className="col-span-2">
                      <span className="text-[#8a8075] dark:text-[#87807a]">Next Auto-Backup</span>
                      <p className="text-[#1c1917] dark:text-[#f0ece6]">{new Date(backupHealth.schedule.nextRun).toLocaleString()}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Schedule */}
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <ToggleRow label="Enable Auto-Backup" checked={backupScheduleEnabled} onChange={setBackupScheduleEnabled} />
                <div>
                  <label className="text-[#8a8075] dark:text-[#87807a]">Every (minutes)</label>
                  <input type="number" min="15" max="10080" step="15" value={backupIntervalMinutes} onChange={e => setBackupIntervalMinutes(Number(e.target.value))}
                    className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500" />
                </div>
                <div>
                  <label className="text-[#8a8075] dark:text-[#87807a]">Keep Last</label>
                  <input type="number" min="1" max="365" value={backupRetention} onChange={e => setBackupRetention(Number(e.target.value))}
                    className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500" />
                </div>
              </div>

              {/* Actions Row */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button onClick={handleBackupNow} disabled={backupRunning}
                  className="px-3 py-1.5 text-xs bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90 flex items-center gap-1.5">
                  <Clock className="size-3" /> {backupRunning ? 'Backing up...' : 'Backup Now'}
                </button>
                <button onClick={handleSaveSchedule}
                  className="px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
                  Save Schedule
                </button>
                <button onClick={handleRefreshHealth}
                  className="px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
                  Refresh Status
                </button>
              </div>
              {backupMsg && <p className="text-xs text-emerald-600 dark:text-emerald-400">{backupMsg}</p>}

              {/* Backup List with Actions */}
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs font-medium text-[#8a8075] dark:text-[#87807a]">Backup Files</span>
                <button onClick={toggleBackups} className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline">
                  {showBackups ? 'Hide' : `${backups.length > 0 ? `Show (${backups.length})` : 'Show'}`}
                </button>
              </div>
              {showBackups && backups.length > 0 && (
                <div className="max-h-48 overflow-y-auto space-y-1.5">
                  {backups.map(b => (
                    <div key={b.name} className="flex items-center justify-between text-[11px] bg-[#f8f6f2] dark:bg-[#141210] px-2.5 py-1.5 rounded gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="text-[#1c1917] dark:text-[#f0ece6] font-mono truncate">{b.name}</div>
                        <div className="text-[#8a8075] dark:text-[#87807a]">{b.size} · {new Date(b.date).toLocaleDateString()}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button onClick={() => handleVerifyBackup(b.name)} disabled={restoreRunning || backupRunning}
                          className="px-2 py-1 text-[10px] border border-[#e8e4de] dark:border-[#2a2724] rounded text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] disabled:opacity-40 disabled:cursor-not-allowed">
                          Verify
                        </button>
                        <button onClick={() => handleRestoreBackup(b.name)} disabled={restoreRunning || backupRunning}
                          className="px-2 py-1 text-[10px] border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-400 rounded hover:bg-amber-50 dark:hover:bg-amber-950/20 disabled:opacity-40 disabled:cursor-not-allowed">
                          Restore
                        </button>
                        <button onClick={() => handleRestoreWithReplay(b.name)} disabled={restoreRunning || backupRunning}
                          className="px-2 py-1 text-[10px] border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-400 rounded hover:bg-emerald-50 dark:hover:bg-emerald-950/20 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1">
                          <RefreshCw className="size-3" /> {restoreRunning ? 'Restoring...' : 'Replay'}
                        </button>
                        <button onClick={() => handleDownloadBackup(b.name)} disabled={restoreRunning || backupRunning}
                          className="px-2 py-1 text-[10px] border border-[#e8e4de] dark:border-[#2a2724] rounded text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1">
                          <Download className="size-3" /> Save
                        </button>
                        <button onClick={() => handleUploadOffsite(b.name)} disabled={restoreRunning || backupRunning}
                          className="px-2 py-1 text-[10px] border border-[#e8e4de] dark:border-[#2a2724] rounded text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] disabled:opacity-40 disabled:cursor-not-allowed">
                          Upload
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {showBackups && backups.length === 0 && (
                <p className="text-xs text-[#8a8075] dark:text-[#87807a]">No backups yet. Click "Backup Now" to create one.</p>
              )}

              {/* Verify Result */}
              {verifyResult && (
                <div className={`text-xs p-2.5 rounded-lg border ${verifyResult.ok ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20' : 'border-rose-200 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/20'}`}>
                  <p className={verifyResult.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}>
                    {verifyResult.ok ? '✅ Backup verified — integrity OK' : `❌ ${verifyResult.error}`}
                  </p>
                  {verifyResult.details && (
                    <div className="mt-1 text-[#8a8075] dark:text-[#87807a]">
                      {Object.entries(verifyResult.details).map(([k, v]) => (
                        <span key={k} className="mr-3">{k}: {String(v)}</span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Restore Confirmation */}
              {restoreConfirm && (
                <div className="text-xs p-3 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/20 space-y-2">
                  <p className="text-rose-700 dark:text-rose-300 font-medium">⚠️ Restore will overwrite current data</p>
                  <p className="text-[#57534e] dark:text-[#a8a09a]">A pre-restore snapshot will be created automatically. You can undo.</p>
                  <div className="flex gap-2">
                    <button onClick={() => handleConfirmRestore(restoreConfirm)}
                      className="px-3 py-1.5 text-xs bg-rose-600 text-white rounded-lg font-medium hover:opacity-90">Confirm Restore</button>
                    <button onClick={() => setRestoreConfirm(null)}
                      className="px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a]">Cancel</button>
                  </div>
                </div>
              )}

              {/* Restore + Replay Confirmation (Zero-Loss) */}
              {restoreReplayConfirm && (
                <div className="text-xs p-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2">
                  <p className="text-emerald-700 dark:text-emerald-300 font-medium">🔄 Restore with Replay — Zero Data Loss</p>
                  <p className="text-[#57534e] dark:text-[#a8a09a]">Restores from backup then replays all operations from the journal to recover data added after the backup. Pre-restore snapshot created automatically.</p>
                  <div className="flex gap-2">
                    <button onClick={() => handleConfirmRestoreWithReplay(restoreReplayConfirm)}
                      className="px-3 py-1.5 text-xs bg-emerald-600 text-white rounded-lg font-medium hover:opacity-90">Confirm Restore + Replay</button>
                    <button onClick={() => setRestoreReplayConfirm(null)}
                      className="px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a]">Cancel</button>
                  </div>
                </div>
              )}

              {/* Offsite Storage Configuration */}
              <div className="border-t border-[#e8e4de] dark:border-[#2a2724] pt-3 mt-2">
                <p className="text-[10px] font-medium text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider mb-2">☁️ Offsite Backup</p>
                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <SelectField label="Provider" value={offsiteProvider} onChange={setOffsiteProvider}
                    options={[['none', 'None (local only)'], ['r2', 'Cloudflare R2'], ['b2', 'Backblaze B2']]} />
                  <div>
                    <label className="text-[#8a8075] dark:text-[#87807a]">Bucket Name</label>
                    <input type="text" value={offsiteBucket} onChange={e => setOffsiteBucket(e.target.value)}
                      className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-[#8a8075] dark:text-[#87807a]">Endpoint URL</label>
                    <input type="text" value={offsiteEndpoint} onChange={e => setOffsiteEndpoint(e.target.value)}
                      placeholder="https://your-account.r2.cloudflarestorage.com"
                      className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500 font-mono" />
                  </div>
                  <div>
                    <label className="text-[#8a8075] dark:text-[#87807a]">Access Key ID</label>
                    <input type="password" value={offsiteAccessKey} onChange={e => setOffsiteAccessKey(e.target.value)}
                      className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500 font-mono" />
                  </div>
                  <div>
                    <label className="text-[#8a8075] dark:text-[#87807a]">Secret Access Key</label>
                    <input type="password" value={offsiteSecret} onChange={e => setOffsiteSecret(e.target.value)}
                      className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-emerald-500 font-mono" />
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <button onClick={handleSaveOffsite}
                    className="px-3 py-1.5 text-xs bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90">Save Offsite Config</button>
                  {offsiteConfigured && <span className="text-[10px] text-emerald-600 dark:text-emerald-400">✅ Configured</span>}
                </div>
              </div>
            </>
          )}

        </div>
      )}

      {/* ─── GROWTH TAB ──────────────────────────────────────── */}
      {activeTab === 'growth' && <GrowthSettings />}

      {/* ─── APPS TAB ─────────────────────────────────────────── */}
      {activeTab === 'apps' && <AppsPage />}

      {/* ─── CONNECTIONS TAB ──────────────────────────────────── */}
      {activeTab === 'connections' && (
        <div className="space-y-4">
          {connOffline && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-950/20 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" />
              Server unreachable — connection status may be outdated
            </div>
          )}
          <div className="flex items-center justify-between">
            <p className="text-xs text-[#8a8075] dark:text-[#87807a]">
              Connect external services so agents can pull real data automatically.
              {connHealth && !connOffline && (
                <span className="ml-2">
                  {connHealth.configured > 0 && <span className="text-emerald-600 dark:text-emerald-400">{connHealth.configured} connected</span>}
                  {connHealth.errored > 0 && <span className="text-rose-600 dark:text-rose-400 ml-2">{connHealth.errored} failing</span>}
                  {connHealth.synced > 0 && <span className="text-[#8a8075] dark:text-[#87807a] ml-2">· {connHealth.synced} synced</span>}
                </span>
              )}
            </p>
            <div className="flex items-center gap-2">
              <button onClick={handleConnRetry} disabled={connRetrying}
                className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1">
                <RefreshCw className={`size-3 ${connRetrying ? 'animate-spin' : ''}`} /> {connRetrying ? 'Polling...' : 'Poll All'}
              </button>
              <button onClick={refreshConnections} className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1">
                <RefreshCw className="size-3" /> Refresh
              </button>
            </div>
          </div>
          <div className="grid gap-4">
            {connList.map(c => {
              const meta = connMeta[c.type];
              if (!meta) return null;
              return (
                <ConnectionCard
                  key={c.type}
                  type={c.type}
                  label={meta.label}
                  icon={meta.icon}
                  description={meta.description}
                  agents={meta.agents}
                  displayName={c.displayName}
                  lastSync={c.lastSync}
                  fields={meta.fields as { key: string; label: string; type: 'text' | 'password' | 'url'; placeholder: string }[]}
                  configured={c.configured}
                  status={c.status as 'connected' | 'error' | 'pending' | 'disabled'}
                  error={c.error}
                  onSave={config => handleConnSave(c.type, config)}
                  onRemove={() => handleConnRemove(c.type)}
                  onRetry={c.status === 'error' ? handleConnRetry : undefined}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* ─── SYSTEM TAB ────────────────────────────────────────── */}
      {activeTab === 'system' && (
        <div className="space-y-4">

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
