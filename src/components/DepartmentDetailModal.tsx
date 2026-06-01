import * as React from 'react';
import { X, Settings, Database, ShieldAlert, Cpu, CheckCircle2, AlertTriangle, RefreshCw, Key, Lock, Eye, EyeOff, Plus } from 'lucide-react';
import { Department } from '../types';

interface DepartmentDetailModalProps {
  dept: Department;
  onClose: () => void;
  onUpdateConfig: (id: string, updates: Partial<Department>) => void;
  onPauseToggle: (id: string) => void;
  onKillToggle: (id: string) => void;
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

export function DepartmentDetailModal({
  dept,
  onClose,
  onUpdateConfig,
  onPauseToggle,
  onKillToggle
}: DepartmentDetailModalProps) {
  const [primaryModel, setPrimaryModel] = React.useState(dept.model);
  const [backupModel, setBackupModel] = React.useState(dept.backupModel);
  const [autonomyLevel, setAutonomyLevel] = React.useState<1 | 2 | 3>(dept.autonomyLevel);
  const [budgetVal, setBudgetVal] = React.useState(dept.dailyBudget);
  const [isSaved, setIsSaved] = React.useState(false);
  const [useSystemKey, setUseSystemKey] = React.useState(dept.useSystemKey ?? true);
  const [apiKey, setApiKey] = React.useState(dept.apiKey || '');
  const [showKey, setShowKey] = React.useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateConfig(dept.id, {
      model: primaryModel,
      backupModel: backupModel,
      autonomyLevel: autonomyLevel as 1 | 2 | 3,
      dailyBudget: budgetVal,
      useSystemKey,
      apiKey: useSystemKey ? undefined : apiKey.trim()
    });
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  const getStatusText = () => {
    if (dept.status === 'paused') return 'Paused';
    if (dept.status === 'killed') return 'Offline';
    if (dept.status === 'degraded') return 'Degraded';
    return 'Active';
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fadeIn">
      <div className="w-full max-w-3xl bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl shadow-xl p-6 relative max-h-[92vh] overflow-y-auto">
        
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 text-[#8a8075] dark:text-[#87807a] hover:text-[#1c1917] dark:hover:text-[#f0ece6] p-1 transition-colors"
          type="button"
          aria-label="Close"
        >
          <X className="size-5" />
        </button>

        <div className="flex items-center gap-3 border-b border-[#e8e4de] dark:border-[#2a2724] pb-4 mb-4 select-none">
          <span className="text-3xl p-2 bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded">{dept.icon}</span>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-heading font-bold text-[#1c1917] dark:text-[#f0ece6]">{dept.name}</h2>
              <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded border ${
                dept.status === 'active' ? 'bg-[#2b6f4c]/10 dark:bg-[#4ade80]/10 border-[#2b6f4c]/30 dark:border-[#4ade80]/30 text-[#2b6f4c] dark:text-[#4ade80]' :
                dept.status === 'paused' ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-500/30 text-[#d97706] dark:text-[#fbbf24]' :
                'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-500/30 text-[#dc2626] dark:text-[#ef4444]'
              }`}>
                {getStatusText()}
              </span>
              {dept.tier && (
                <span className={`text-[8px] font-mono font-bold uppercase tracking-widest px-1.5 py-0.5 rounded border ${
                  dept.tier === 'orchestrator' ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400' :
                  dept.tier === 'head' ? 'bg-violet-50 dark:bg-violet-950/20 border-violet-200 dark:border-violet-500/30 text-violet-700 dark:text-violet-400' :
                  'bg-[#f8f6f2] dark:bg-[#141210] border-[#e8e4de] dark:border-[#2a2724] text-[#8a8075] dark:text-[#87807a]'
                }`}>
                  {dept.tier === 'orchestrator' ? 'Orchestrator' : dept.tier === 'head' ? 'Dept Head' : 'Worker'}
                </span>
              )}
            </div>
            <p className="text-xs text-[#8a8075] dark:text-[#87807a] font-medium font-heading mt-1">ID: {dept.id}</p>
            {dept.departmentId && (
              <p className="text-[10px] text-[var(--color-accent)] font-mono mt-0.5">
                Dept: {dept.departmentId === 'exec-ops' ? 'Executive & Financial Operations' :
                       dept.departmentId === 'sec-risk' ? 'Security, Risk & Compliance' :
                       dept.departmentId === 'engineering' ? 'Core Engineering & Product Delivery' :
                       dept.departmentId === 'marketing' ? 'Marketing, Growth & Analytics' :
                       dept.departmentId === 'sales' ? 'Sales, Intelligence & Support' : dept.departmentId}
                {dept.departmentHeadId && ` · Head: ${dept.departmentHeadId}`}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-6 select-none">
          
          <div className="md:col-span-2 space-y-4">
            <h3 className="text-xs font-mono font-bold text-[#8a8075] dark:text-[#87807a] uppercase tracking-widest border-b border-[#e8e4de] dark:border-[#2a2724] pb-1.5 flex items-center gap-1.5">
              <Settings className="size-3.5" /> Configuration
            </h3>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-[10px] font-mono text-[#57534e] dark:text-[#a8a09a] uppercase tracking-wider mb-1">
                  Primary Model
                </label>
                <select
                  value={primaryModel}
                  onChange={(e) => setPrimaryModel(e.target.value)}
                  className="w-full bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] focus:border-[#2b6f4c] dark:focus:border-[#4ade80] outline-none text-[#1c1917] dark:text-[#f0ece6] px-2.5 py-1.5 rounded text-xs transition-all"
                >
                  {LLM_OPTIONS.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-mono text-[#57534e] dark:text-[#a8a09a] uppercase tracking-wider mb-1">
                  Backup Model
                </label>
                <select
                  value={backupModel}
                  onChange={(e) => setBackupModel(e.target.value)}
                  className="w-full bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] focus:border-[#2b6f4c] dark:focus:border-[#4ade80] outline-none text-[#1c1917] dark:text-[#f0ece6] px-2.5 py-1.5 rounded text-xs transition-all"
                >
                  {LLM_OPTIONS.map(opt => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-mono text-[#57534e] dark:text-[#a8a09a] uppercase tracking-wider mb-1.5">
                  Autonomy Level
                </label>
                <div className="space-y-1.5">
                  {[1, 2, 3].map(lvl => (
                    <label 
                      key={lvl}
                      className={`flex items-center gap-2 p-2 rounded border cursor-pointer text-xs transition-colors ${
                        autonomyLevel === lvl 
                          ? 'border-[#2b6f4c]/40 dark:border-[#4ade80]/40 bg-[#2b6f4c]/5 dark:bg-[#4ade80]/5 text-[#1c1917] dark:text-[#f0ece6]' 
                          : 'border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#141210] text-[#8a8075] dark:text-[#87807a]'
                      }`}
                    >
                      <input 
                        type="radio" 
                        name="modal-autonomy"
                        checked={autonomyLevel === lvl}
                        onChange={() => setAutonomyLevel(lvl as 1 | 2 | 3)}
                        className="accent-[#2b6f4c] dark:accent-[#4ade80] size-3.5 shrink-0" 
                      />
                      <div>
                        <span className="font-bold block">Level {lvl}</span>
                        <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">
                          {lvl === 1 && 'Routine tasks only'}
                          {lvl === 2 && 'Sandbox deployment allowed'}
                          {lvl === 3 && 'Full autonomous mode'}
                        </span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono text-[#57534e] dark:text-[#a8a09a] uppercase tracking-wider mb-1">
                  Daily Budget (USD)
                </label>
                <input
                  type="number"
                  min="0.1"
                  step="0.5"
                  value={budgetVal}
                  onChange={(e) => setBudgetVal(parseFloat(e.target.value) || 0.1)}
                  className="w-full bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] focus:border-[#2b6f4c] dark:focus:border-[#4ade80] outline-none text-[#1c1917] dark:text-[#f0ece6] px-2.5 py-2 rounded text-xs font-mono transition-all"
                />
              </div>

              <div className="border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2]/50 dark:bg-[#141210]/50 p-2.5 rounded space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-mono font-bold text-[#2b6f4c] dark:text-[#4ade80] uppercase tracking-wider flex items-center gap-1">
                    <Key className="size-3" /> API Key
                  </label>
                  <span className="text-[8px] font-mono text-[#8a8075] dark:text-[#87807a]">Encrypted</span>
                </div>

                <div className="grid grid-cols-2 gap-1.5 font-mono text-[9px]">
                  <button
                    type="button"
                    onClick={() => setUseSystemKey(true)}
                    className={`py-1.5 px-2 border rounded transition-colors flex items-center justify-center gap-1 ${
                      useSystemKey 
                        ? 'border-[#2b6f4c]/30 dark:border-[#4ade80]/30 bg-[#2b6f4c]/5 dark:bg-[#4ade80]/5 text-[#2b6f4c] dark:text-[#4ade80]' 
                        : 'border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#141210] text-[#8a8075] dark:text-[#87807a]'
                    }`}
                  >
                    <Lock className="size-2.5" /> System Key
                  </button>
                  <button
                    type="button"
                    onClick={() => setUseSystemKey(false)}
                    className={`py-1.5 px-2 border rounded transition-colors flex items-center justify-center gap-1 ${
                      !useSystemKey 
                        ? 'border-[#2b6f4c]/30 dark:border-[#4ade80]/30 bg-[#2b6f4c]/5 dark:bg-[#4ade80]/5 text-[#2b6f4c] dark:text-[#4ade80]' 
                        : 'border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#141210] text-[#8a8075] dark:text-[#87807a]'
                    }`}
                  >
                    <Plus className="size-2.5" /> Custom
                  </button>
                </div>

                {!useSystemKey && (
                  <div className="space-y-1">
                    <div className="relative">
                      <input
                        type={showKey ? 'text' : 'password'}
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder="sk-..."
                        className="w-full pr-8 text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKey(!showKey)}
                        className="absolute inset-y-0 right-0 pr-2 flex items-center text-[#8a8075] dark:text-[#87807a] hover:text-[#2b6f4c] dark:hover:text-[#4ade80] focus:outline-none"
                        aria-label={showKey ? "Hide" : "Show"}
                      >
                        {showKey ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-2 w-full">
                <button
                  type="submit"
                  className="w-full flex items-center justify-center gap-1.5 py-2 bg-[#2b6f4c] dark:bg-[#4ade80] hover:bg-[#2b6f4c]/90 dark:hover:bg-[#4ade80]/90 text-white dark:text-[#141210] font-medium text-xs rounded-lg transition-all font-heading tracking-wide border border-transparent"
                >
                  {isSaved ? (
                    <><CheckCircle2 className="size-3.5" /> Saved ✓</>
                  ) : (
                    <><Database className="size-3.5" /> Save Configuration</>
                  )}
                </button>
              </div>
            </form>

            <div className="border border-[#e8e4de] dark:border-[#2a2724] p-3 rounded bg-red-50 dark:bg-red-950/5 space-y-2 mt-4">
              <span className="text-[10px] font-mono font-bold text-[#dc2626] dark:text-[#ef4444] uppercase tracking-widest block flex items-center gap-1">
                <ShieldAlert className="size-3.5" /> Controls
              </span>
              
              <div className="flex gap-2 font-mono text-[10px]">
                <button
                  type="button"
                  onClick={() => onPauseToggle(dept.id)}
                  className={`flex-1 py-1.5 border rounded transition-colors ${
                    dept.status === 'paused' 
                      ? 'border-[#2b6f4c]/40 dark:border-[#4ade80]/40 bg-[#2b6f4c]/5 dark:bg-[#4ade80]/5 text-[#2b6f4c] dark:text-[#4ade80]' 
                      : 'border-[#e8e4de] dark:border-[#2a2724] text-[#57534e] dark:text-[#a8a09a]'
                  }`}
                >
                  {dept.status === 'paused' ? 'Resume' : 'Pause'}
                </button>
                <button
                  type="button"
                  onClick={() => onKillToggle(dept.id)}
                  className={`flex-1 py-1.5 border rounded transition-colors ${
                    dept.status === 'killed' 
                      ? 'border-transparent bg-red-500 text-white' 
                      : 'border-[#e8e4de] dark:border-[#2a2724] text-[#57534e] dark:text-[#a8a09a] hover:text-[#dc2626] dark:hover:text-[#ef4444]'
                  }`}
                >
                  {dept.status === 'killed' ? 'Restore' : 'Stop'}
                </button>
              </div>
            </div>
          </div>

          <div className="md:col-span-3 flex flex-col justify-between h-full">
            <div className="space-y-4">
              <h3 className="text-xs font-mono font-bold text-[#8a8075] dark:text-[#87807a] uppercase tracking-widest border-b border-[#e8e4de] dark:border-[#2a2724] pb-1.5 flex items-center gap-1.5">
                <Database className="size-3.5 text-[#2b6f4c] dark:text-[#4ade80]" /> Overview
              </h3>

              <div className="text-xs text-[#57534e] dark:text-[#a8a09a] bg-[#f8f6f2] dark:bg-[#141210] p-3 border border-[#e8e4de] dark:border-[#2a2724] rounded italic leading-relaxed">
                &ldquo;{dept.role}&rdquo;
              </div>

              <div className="grid grid-cols-2 gap-3 font-mono text-[11px] leading-relaxed">
                <div className="bg-[#f8f6f2] dark:bg-[#141210]/40 border border-[#e8e4de] dark:border-[#2a2724] p-2.5 rounded">
                  <span className="text-[#8a8075] dark:text-[#87807a] block text-[9px] uppercase tracking-wider">Current Task</span>
                  <span className="text-[#1c1917] dark:text-[#f0ece6] block truncate mt-1 font-heading font-medium">{dept.currentTask}</span>
                </div>
                <div className="bg-[#f8f6f2] dark:bg-[#141210]/40 border border-[#e8e4de] dark:border-[#2a2724] p-2.5 rounded">
                  <span className="text-[#8a8075] dark:text-[#87807a] block text-[9px] uppercase tracking-wider">Daily Spend</span>
                  <span className="text-[#2b6f4c] dark:text-[#4ade80] block mt-1 font-bold">
                    ${dept.costToday.toFixed(2)} / ${dept.dailyBudget.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="space-y-2 mt-4 select-none">
                <span className="text-[10px] font-mono font-bold text-[#8a8075] dark:text-[#87807a] uppercase tracking-widest block flex items-center justify-between">
                  <span>Activity Log</span>
                  <span className="text-[#2b6f4c] dark:text-[#4ade80] flex items-center gap-1">
                    <span className="size-1 bg-[#2b6f4c] dark:bg-[#4ade80] rounded-full" /> Live
                  </span>
                </span>

                <div className="bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded p-3 h-[200px] overflow-y-auto space-y-2 font-mono text-[10.5px] leading-relaxed select-text">
                  {dept.logs.map((log, li) => {
                    const isSec = log.type === 'security';
                    const isWarn = log.type === 'warning';
                    return (
                      <div key={li} className="flex items-start gap-1.5 border-b border-[#e8e4de] dark:border-[#2a2724]/60 pb-1 text-[#57534e] dark:text-[#a8a09a]">
                        <span className="text-[#8a8075] dark:text-[#87807a] shrink-0">[{log.timestamp}]</span>
                        <span className={isSec ? 'text-[#dc2626]' : isWarn ? 'text-[#d97706]' : 'text-[#2b6f4c] dark:text-[#4ade80]'}>&rarr;</span>
                        <p>{log.message}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <p className="text-[10px] text-[#8a8075] dark:text-[#87807a] text-center pt-4 border-t border-[#e8e4de] dark:border-[#2a2724] mt-4">
              Configuration changes take effect immediately
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
