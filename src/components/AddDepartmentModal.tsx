import * as React from 'react';
import { Department } from '../types';
import { X, Plus, Trash, Key, Lock, Eye, EyeOff } from 'lucide-react';

interface AddDepartmentModalProps {
  onClose: () => void;
  onCreate: (dept: Department) => void;
}

const LLM_OPTIONS = [
  'Claude Opus 4',
  'Claude Sonnet 4',
  'Claude Haiku 4.5',
  'GPT-4o',
  'GPT-4o mini',
  'Gemini 2.0 Pro',
  'Perplexity Pro',
  'Custom Model'
];

const EMOJI_OPTIONS = [
  '👑', '💵', '🚀', '📉', '🛡️', '🎯', '📈', '💬', '⚙️', '📊', 
  '📝', '📱', '🗣️', '🔍', '🕵️', '📡', '⚠️', '⚖️', '🧠', '🌐', 
  '🚨', '🧪', '🛠️', '⚡'
];

const ACCENT_COLORS = ['teal', 'violet', 'emerald', 'indigo', 'rose', 'amber'];

export function AddDepartmentModal({ onClose, onCreate }: AddDepartmentModalProps) {
  const [name, setName] = React.useState('');
  const [role, setRole] = React.useState('');
  const [primaryModel, setPrimaryModel] = React.useState('Claude Sonnet 4');
  const [backupModel, setBackupModel] = React.useState('GPT-4o mini');
  const [autonomyLevel, setAutonomyLevel] = React.useState<1 | 2 | 3>(1);
  const [dailyBudget, setDailyBudget] = React.useState(5.0);
  const [kpiLabels, setKpiLabels] = React.useState<string[]>(['Accuracy']);
  const [newKpi, setNewKpi] = React.useState('');
  const [selectedEmoji, setSelectedEmoji] = React.useState('👑');
  const [selectedAccent, setSelectedAccent] = React.useState('teal');
  const [useSystemKey, setUseSystemKey] = React.useState(true);
  const [apiKey, setApiKey] = React.useState('');
  const [showKey, setShowKey] = React.useState(false);

  const addKpi = () => {
    if (newKpi.trim() && kpiLabels.length < 3) {
      setKpiLabels([...kpiLabels, newKpi.trim()]);
      setNewKpi('');
    }
  };

  const removeKpi = (index: number) => {
    setKpiLabels(kpiLabels.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const metrics = kpiLabels.map(label => {
      let val: string | number = '98%';
      if (label.toLowerCase().includes('cost') || label.toLowerCase().includes('spend')) {
        val = '$0.00';
      } else if (label.toLowerCase().includes('count') || label.toLowerCase().includes('ticket') || label.toLowerCase().includes('done')) {
        val = 0;
      }
      return { label, value: val };
    });

    const newDept: Department = {
      id: name.toLowerCase().replace(/\s+/g, '-'),
      name: name.trim(),
      role: role.trim() || 'Autonomous operator',
      model: primaryModel,
      backupModel: backupModel,
      autonomyLevel,
      tier: 'worker',
      status: 'active',
      currentTask: 'Initializing...',
      progress: 0,
      metrics,
      costToday: 0,
      dailyBudget,
      lastAction: 'Agent created',
      lastActionTime: '1s ago',
      logs: [
        { timestamp: new Date().toTimeString().split(' ')[0], message: 'Agent created', type: 'info' }
      ],
      icon: selectedEmoji,
      accentColor: selectedAccent,
      useSystemKey,
      apiKey: useSystemKey ? undefined : apiKey.trim()
    };

    onCreate(newDept);
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-md flex items-center justify-center p-4 z-50">
      <div className="w-full max-w-2xl bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl shadow-xl p-6 relative max-h-[90vh] overflow-y-auto">
        
        <div className="flex items-center justify-between border-b border-[#e8e4de] dark:border-[#2a2724] pb-4 mb-5">
          <h2 className="text-xl font-heading font-semibold text-[#1c1917] dark:text-[#f0ece6] flex items-center gap-2">
            <Plus className="size-5" /> Add New Agent
          </h2>
          <button 
            type="button" 
            onClick={onClose}
            className="p-1 hover:bg-[#f8f6f2] dark:hover:bg-[#141210] text-[#8a8075] dark:text-[#87807a] hover:text-[#1c1917] dark:hover:text-[#f0ece6] rounded transition-colors"
          >
            <X className="size-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-heading text-[#57534e] dark:text-[#a8a09a] uppercase tracking-wider mb-1">
                Agent Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. PR Agent"
                className="w-full"
              />
            </div>

            <div>
              <label className="block text-sm font-heading text-[#57534e] dark:text-[#a8a09a] uppercase tracking-wider mb-1">
                Daily Budget (USD)
              </label>
              <input
                type="number"
                min="0.1"
                step="0.1"
                required
                value={dailyBudget}
                onChange={(e) => setDailyBudget(parseFloat(e.target.value) || 0)}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-heading text-[#57534e] dark:text-[#a8a09a] uppercase tracking-wider mb-1">
              Role & Description
            </label>
            <textarea
              rows={2}
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Describe what this agent does..."
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-heading text-[#57534e] dark:text-[#a8a09a] uppercase tracking-wider mb-1">
                Primary AI Model
              </label>
              <select
                value={primaryModel}
                onChange={(e) => setPrimaryModel(e.target.value)}
              >
                {LLM_OPTIONS.map(opt => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-heading text-[#57534e] dark:text-[#a8a09a] uppercase tracking-wider mb-1">
                Backup Model
              </label>
              <select
                value={backupModel}
                onChange={(e) => setBackupModel(e.target.value)}
              >
                {LLM_OPTIONS.map(opt => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2]/50 dark:bg-[#141210]/50 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-heading font-bold text-[#2b6f4c] dark:text-[#4ade80] uppercase tracking-wider flex items-center gap-1.5">
                <Key className="size-3.5" /> API Key
              </label>
              <span className="text-[9px] font-mono text-[#8a8075] dark:text-[#87807a]">Encrypted</span>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setUseSystemKey(true)}
                className={`flex items-center justify-center gap-1.5 text-xs font-heading font-medium py-2.5 px-3 border rounded transition-all active:scale-[0.98] ${
                  useSystemKey 
                    ? 'border-[#2b6f4c] dark:border-[#4ade80] bg-[#2b6f4c]/10 dark:bg-[#4ade80]/10 text-[#2b6f4c] dark:text-[#4ade80]' 
                    : 'border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] text-[#8a8075] dark:text-[#87807a]'
                }`}
              >
                <Lock className="size-3.5" /> Use System Key
              </button>
              <button
                type="button"
                onClick={() => setUseSystemKey(false)}
                className={`flex items-center justify-center gap-1.5 text-xs font-heading font-medium py-2.5 px-3 border rounded transition-all active:scale-[0.98] ${
                  !useSystemKey 
                    ? 'border-[#2b6f4c] dark:border-[#4ade80] bg-[#2b6f4c]/10 dark:bg-[#4ade80]/10 text-[#2b6f4c] dark:text-[#4ade80]' 
                    : 'border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] text-[#8a8075] dark:text-[#87807a]'
                }`}
              >
                <Plus className="size-3.5" /> Custom Key
              </button>
            </div>

            {useSystemKey ? (
              <p className="text-[11px] text-[#8a8075] dark:text-[#87807a] leading-relaxed font-heading p-2.5 bg-white dark:bg-[#141210] rounded border border-[#e8e4de] dark:border-[#2a2724]">
                Uses the central API key from your environment configuration.
              </p>
            ) : (
              <div className="space-y-1.5">
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder="Enter API key (e.g. sk-proj-...)"
                    className="w-full pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey(!showKey)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#8a8075] dark:text-[#87807a] hover:text-[#2b6f4c] dark:hover:text-[#4ade80] focus:outline-none"
                    aria-label={showKey ? "Hide" : "Show"}
                  >
                    {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                <span className="text-[10px] text-[#8a8075] dark:text-[#87807a] font-mono block">
                  Stored locally in your browser session.
                </span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-heading text-[#57534e] dark:text-[#a8a09a] uppercase tracking-wider mb-2">
              Autonomy Level
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[1, 2, 3].map((lvl) => (
                <label 
                  key={lvl}
                  className={`flex flex-col p-3 rounded border text-left cursor-pointer transition-all ${
                    autonomyLevel === lvl 
                      ? 'bg-[#2b6f4c]/5 dark:bg-[#4ade80]/5 border-[#2b6f4c] dark:border-[#4ade80] text-[#2b6f4c] dark:text-[#4ade80]' 
                      : 'bg-white dark:bg-[#141210]/40 border-[#e8e4de] dark:border-[#2a2724] text-[#8a8075] dark:text-[#87807a]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-heading font-bold text-sm mb-1">
                    <input 
                      type="radio" 
                      name="autonomy" 
                      checked={autonomyLevel === lvl}
                      onChange={() => setAutonomyLevel(lvl as 1 | 2 | 3)}
                      className="accent-[#2b6f4c] dark:accent-[#4ade80] size-4" 
                    />
                    Level {lvl}
                  </div>
                  <span className="text-xs text-[#8a8075] dark:text-[#87807a] leading-tight">
                    {lvl === 1 && 'Routine only. Escalate budgets > $500.'}
                    {lvl === 2 && 'Autonomous with sandbox validation.'}
                    {lvl === 3 && 'Full autonomy. Auto-deploy.'}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-heading text-[#57534e] dark:text-[#a8a09a] uppercase tracking-wider mb-2">
                Icon ({selectedEmoji})
              </label>
              <div className="grid grid-cols-8 gap-1.5 p-2 bg-[#f8f6f2]/50 dark:bg-[#141210]/50 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] max-h-[105px] overflow-y-auto">
                {EMOJI_OPTIONS.map(emoji => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setSelectedEmoji(emoji)}
                    className={`text-lg p-1.5 rounded hover:bg-white dark:hover:bg-[#1c1917] transition-colors ${
                      selectedEmoji === emoji ? 'bg-[#2b6f4c]/20 dark:bg-[#4ade80]/20 border border-[#2b6f4c] dark:border-[#4ade80]' : ''
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-heading text-[#57534e] dark:text-[#a8a09a] uppercase tracking-wider mb-2">
                Accent Color
              </label>
              <div className="flex flex-wrap gap-2.5 p-3.5 bg-[#f8f6f2]/50 dark:bg-[#141210]/50 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] h-[105px] items-center">
                {ACCENT_COLORS.map(color => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedAccent(color)}
                    className={`size-7 rounded-full border-2 transition-transform capitalize active:scale-95 ${
                      selectedAccent === color ? 'scale-110' : 'opacity-60 hover:opacity-100'
                    }`}
                    style={{
                      backgroundColor: 
                        color === 'teal' ? '#2b6f4c' : 
                        color === 'violet' ? '#6c5ce7' : 
                        color === 'emerald' ? '#16a34a' : 
                        color === 'indigo' ? '#4f46e5' : 
                        color === 'rose' ? '#dc2626' : '#d97706',
                      borderColor: selectedAccent === color ? '#1c1917' : 'transparent'
                    }}
                    title={color}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-heading text-[#57534e] dark:text-[#a8a09a] uppercase tracking-wider mb-1 flex justify-between">
              <span>KPI Metrics (Max 3)</span>
              <span className="text-xs text-[var(--color-warning)]">{kpiLabels.length}/3</span>
            </label>
            
            <div className="flex gap-2">
              <input
                type="text"
                value={newKpi}
                onChange={(e) => setNewKpi(e.target.value)}
                placeholder="e.g. Accuracy, Tickets..."
                disabled={kpiLabels.length >= 3}
                className="flex-1 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={addKpi}
                disabled={kpiLabels.length >= 3}
                className="bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] px-3 py-1 rounded text-sm font-medium disabled:opacity-50 transition-colors"
              >
                Add
              </button>
            </div>

            <div className="flex flex-wrap gap-2 mt-2">
              {kpiLabels.map((lbl, i) => (
                <div key={i} className="flex items-center gap-1.5 bg-[#2b6f4c]/10 dark:bg-[#4ade80]/10 border border-[#2b6f4c]/30 dark:border-[#4ade80]/30 px-2.5 py-1 rounded text-[#2b6f4c] dark:text-[#4ade80] text-xs font-heading">
                  <span>{lbl}</span>
                  <button 
                    type="button" 
                    onClick={() => removeKpi(i)}
                    className="p-0.5 hover:bg-[#2b6f4c]/20 dark:hover:bg-[#4ade80]/20 rounded-full"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#e8e4de] dark:border-[#2a2724]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-transparent text-[#57534e] dark:text-[#a8a09a] hover:text-[#1c1917] dark:hover:text-[#f0ece6] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg font-heading text-sm transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-5 py-2 bg-[#2b6f4c] dark:bg-[#4ade80] hover:bg-[#2b6f4c]/90 dark:hover:bg-[#4ade80]/90 text-white dark:text-[#141210] font-medium font-heading text-sm rounded-lg transition-all disabled:opacity-50"
            >
              Create Agent
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
