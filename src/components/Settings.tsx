import * as React from 'react';
import { Settings as SettingsIcon, Key, Palette, Bot, Bell, Download, Building2, Sun, RefreshCw, Globe } from 'lucide-react';
import { useOrg } from '../context/OrgContext';
import { api } from '../api/client';

export function SettingsPage() {
  const { currentOrg, switchOrg, organizations } = useOrg();
  const [showCreateOrg, setShowCreateOrg] = React.useState(false);
  const [newOrgName, setNewOrgName] = React.useState('');
  const [newOrgSlug, setNewOrgSlug] = React.useState('');
  const [apiKeyAnthropic, setApiKeyAnthropic] = React.useState('');
  const [apiKeyOpenAI, setApiKeyOpenAI] = React.useState('');
  const [apiKeyGemini, setApiKeyGemini] = React.useState('');
  const [defaultModel, setDefaultModel] = React.useState('claude-sonnet-4');
  const [defaultBudget, setDefaultBudget] = React.useState(25);
  const [defaultAutonomy, setDefaultAutonomy] = React.useState(5);
  const [showApiKeys, setShowApiKeys] = React.useState(false);
  const [notifyApprovals, setNotifyApprovals] = React.useState(true);
  const [notifyErrors, setNotifyErrors] = React.useState(true);
  const [notifySecurity, setNotifySecurity] = React.useState(true);

  const handleCreateOrg = async () => {
    if (!newOrgName || !newOrgSlug) return;
    try {
      const org = await api.orgs.create({ name: newOrgName, slug: newOrgSlug } as any);
      switchOrg(org.id);
      setShowCreateOrg(false);
      setNewOrgName('');
      setNewOrgSlug('');
    } catch (err) {
      console.error('Create org failed:', err);
    }
  };

  return (
    <div className="space-y-5 pt-2 select-none">
      <div className="border-b border-[#e8e4de] dark:border-[#2a2724] pb-3">
        <h2 className="text-xl font-semibold text-[#1c1917] dark:text-[#f0ece6] tracking-tight flex items-center gap-2">
          <SettingsIcon className="size-5" /> Settings
        </h2>
        <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mt-1">Configure your AI command center</p>
      </div>

      {/* 🔑 API Keys */}
      <div className="glass-card rounded-xl p-4 border border-[#e8e4de] dark:border-[#2a2724] space-y-3">
        <button onClick={() => setShowApiKeys(!showApiKeys)} className="w-full flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">
            <Key className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
            AI Provider Keys
          </div>
          <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">{showApiKeys ? '▲' : '▼'}</span>
        </button>
        {!showApiKeys && (
          <p className="text-xs text-[#57534e] dark:text-[#a8a09a]">
            Connect your AI models to activate agents. Currently offline.
          </p>
        )}
        {showApiKeys && (
          <div className="space-y-3 pt-1">
            <div>
              <label className="text-[10px] font-medium text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">Anthropic (Claude)</label>
              <input type="password" placeholder="sk-ant-..." value={apiKeyAnthropic} onChange={e => setApiKeyAnthropic(e.target.value)}
                className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80] font-mono" />
            </div>
            <div>
              <label className="text-[10px] font-medium text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">OpenAI (GPT)</label>
              <input type="password" placeholder="sk-proj-..." value={apiKeyOpenAI} onChange={e => setApiKeyOpenAI(e.target.value)}
                className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80] font-mono" />
            </div>
            <div>
              <label className="text-[10px] font-medium text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">Google (Gemini)</label>
              <input type="password" placeholder="AIza..." value={apiKeyGemini} onChange={e => setApiKeyGemini(e.target.value)}
                className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80] font-mono" />
            </div>
            <button className="px-3 py-1.5 text-xs bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90">
              Save Keys
            </button>
          </div>
        )}
      </div>

      {/* 🤖 Default Agent Config */}
      <div className="glass-card rounded-xl p-4 border border-[#e8e4de] dark:border-[#2a2724] space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">
          <Bot className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
          Default Agent Configuration
        </div>
        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="text-[#8a8075] dark:text-[#87807a]">Default Model</label>
            <select value={defaultModel} onChange={e => setDefaultModel(e.target.value)}
              className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]">
              <option value="claude-opus-4">Claude Opus 4</option>
              <option value="claude-sonnet-4">Claude Sonnet 4</option>
              <option value="claude-haiku-4">Claude Haiku 4</option>
              <option value="gpt-4o">GPT-4o</option>
              <option value="gpt-o3">OpenAI o3</option>
              <option value="gemini-pro">Gemini 2.5 Pro</option>
              <option value="gemini-flash">Gemini 2.0 Flash</option>
            </select>
          </div>
          <div>
            <label className="text-[#8a8075] dark:text-[#87807a]">Daily Budget ($)</label>
            <input type="number" value={defaultBudget} onChange={e => setDefaultBudget(Number(e.target.value))}
              className="w-full mt-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-2 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]" />
          </div>
          <div>
            <label className="text-[#8a8075] dark:text-[#87807a]">Autonomy Level (1-10)</label>
            <div className="flex items-center gap-2 mt-1">
              <input type="range" min="1" max="10" value={defaultAutonomy} onChange={e => setDefaultAutonomy(Number(e.target.value))}
                className="flex-1 accent-[#2b6f4c] dark:accent-[#4ade80]" />
              <span className="text-xs font-mono text-[#2b6f4c] dark:text-[#4ade80] w-4">{defaultAutonomy}</span>
            </div>
          </div>
        </div>
        <button className="px-3 py-1.5 text-xs bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90">
          Save Defaults
        </button>
      </div>

      {/* 🔔 Notifications */}
      <div className="glass-card rounded-xl p-4 border border-[#e8e4de] dark:border-[#2a2724] space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">
          <Bell className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
          Notifications
        </div>
        <div className="space-y-2 text-xs">
          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" checked={notifyApprovals} onChange={e => setNotifyApprovals(e.target.checked)}
              className="accent-[#2b6f4c] dark:accent-[#4ade80]" />
            <span className="text-[#1c1917] dark:text-[#f0ece6]">Approval Requests</span>
          </label>
          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" checked={notifyErrors} onChange={e => setNotifyErrors(e.target.checked)}
              className="accent-[#2b6f4c] dark:accent-[#4ade80]" />
            <span className="text-[#1c1917] dark:text-[#f0ece6]">Agent Errors & Warnings</span>
          </label>
          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" checked={notifySecurity} onChange={e => setNotifySecurity(e.target.checked)}
              className="accent-[#2b6f4c] dark:accent-[#4ade80]" />
            <span className="text-[#1c1917] dark:text-[#f0ece6]">Security Alerts</span>
          </label>
        </div>
      </div>

      {/* Organization Info */}
      <div className="glass-card rounded-xl p-4 border border-[#e8e4de] dark:border-[#2a2724] space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">
          <Building2 className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
          Organization
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <div>
            <span className="text-[#8a8075] dark:text-[#87807a]">Name</span>
            <p className="text-[#1c1917] dark:text-[#f0ece6] font-medium">{currentOrg?.name || '-'}</p>
          </div>
          <div>
            <span className="text-[#8a8075] dark:text-[#87807a]">Slug</span>
            <p className="text-[#1c1917] dark:text-[#f0ece6] font-medium font-mono">{currentOrg?.slug || '-'}</p>
          </div>
        </div>
        {organizations.length > 1 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {organizations.map(org => (
              <button key={org.id} onClick={() => switchOrg(org.id)}
                className={`px-3 py-1.5 rounded-lg text-xs border transition-all ${org.id === currentOrg?.id ? 'border-[#2b6f4c] dark:border-[#4ade80] bg-[#2b6f4c]/5 dark:bg-[#4ade80]/5 text-[#2b6f4c] dark:text-[#4ade80] font-medium' : 'border-[#e8e4de] dark:border-[#2a2724] text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210]'}`}>
                {org.name}
              </button>
            ))}
          </div>
        )}
        <button onClick={() => setShowCreateOrg(true)} className="text-xs text-[#2b6f4c] dark:text-[#4ade80] hover:underline">+ Create Organization</button>
        {showCreateOrg && (
          <div className="flex items-center gap-2 mt-2">
            <input type="text" placeholder="Org name" value={newOrgName} onChange={e => { setNewOrgName(e.target.value); setNewOrgSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')); }}
              className="flex-1 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-1.5 text-xs text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]" />
            <input type="text" placeholder="slug" value={newOrgSlug} onChange={e => setNewOrgSlug(e.target.value)}
              className="w-28 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-1.5 text-xs font-mono text-[#1c1917] dark:text-[#f0ece6] outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]" />
            <button onClick={handleCreateOrg} className="px-3 py-1.5 text-xs bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90">Create</button>
            <button onClick={() => setShowCreateOrg(false)} className="px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a]">Cancel</button>
          </div>
        )}
      </div>

      {/* Quick Actions */}
      <div className="glass-card rounded-xl p-4 border border-[#e8e4de] dark:border-[#2a2724] space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">
          <RefreshCw className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
          Quick Actions
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
            <Download className="size-3" /> Export All Data
          </button>
          <button className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
            <RefreshCw className="size-3" /> Restart All Agents
          </button>
          <button className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all">
            <Globe className="size-3" /> System Health Check
          </button>
        </div>
      </div>
    </div>
  );
}