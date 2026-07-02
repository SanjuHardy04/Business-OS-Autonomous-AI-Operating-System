import * as React from 'react';
import { FileText, Play, RotateCcw, Activity, ChevronDown, ChevronRight, CheckCircle, XCircle, Clock, AlertCircle } from 'lucide-react';
import { api } from '../api/client';
import type { Sop, SopExecution } from '../../server/sop/types';

export function SOPList() {
  const [sops, setSops] = React.useState<Sop[]>([]);
  const [executions, setExecutions] = React.useState<SopExecution[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [selectedDept, setSelectedDept] = React.useState<string>('');
  const [expandedSop, setExpandedSop] = React.useState<string | null>(null);
  const [running, setRunning] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState('');

  const loadData = React.useCallback(async () => {
    try {
      const [sopsData, execsData] = await Promise.all([
        api.sops.list(selectedDept || undefined),
        api.sops.executions(),
      ]);
      setSops(sopsData);
      setExecutions(execsData);
    } catch {
      setMessage('Failed to load SOPs');
    } finally {
      setLoading(false);
    }
  }, [selectedDept]);

  React.useEffect(() => { loadData(); }, [loadData]);

  const handleRun = async (id: string) => {
    setRunning(id);
    setMessage('');
    try {
      await api.sops.run(id);
      const execs = await api.sops.executions();
      setExecutions(execs);
      setMessage('SOP executed successfully');
    } catch (e: any) {
      setMessage(e.message || 'Failed to run SOP');
    } finally {
      setRunning(null);
    }
  };

  const departments = [
    { id: '', label: 'All Departments' },
    { id: 'exec-ops', label: 'Executive & Financial Ops' },
    { id: 'sec-risk', label: 'Security, Risk & Compliance' },
    { id: 'engineering', label: 'Engineering' },
    { id: 'marketing', label: 'Marketing' },
    { id: 'sales', label: 'Sales & Support' },
  ];

  function statusIcon(status: string) {
    switch (status) {
      case 'completed': return <CheckCircle className="size-3.5 text-emerald-500" />;
      case 'running': return <Activity className="size-3.5 text-blue-500 animate-pulse" />;
      case 'failed': return <XCircle className="size-3.5 text-rose-500" />;
      case 'cancelled': return <AlertCircle className="size-3.5 text-amber-500" />;
      default: return <Clock className="size-3.5 text-[#8a8075] dark:text-[#87807a]" />;
    }
  }

  const recentExecs = executions.slice(0, 10);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-sm text-[#8a8075] dark:text-[#87807a]">
        Loading SOPs...
      </div>
    );
  }

  return (
    <div className="space-y-6 pt-2 select-none">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e8e4de] dark:border-[#2a2724] pb-4">
        <div>
          <h2 className="text-xl font-semibold text-[#1c1917] dark:text-[#f0ece6] tracking-tight flex items-center gap-2">
            <FileText className="size-5 text-[#2b6f4c] dark:text-[#4ade80]" />
            SOP Engine
          </h2>
          <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mt-1">
            Standard Operating Procedures — automated step-by-step recipes for every department
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadData}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all"
          >
            <RotateCcw className="size-3" /> Refresh
          </button>
        </div>
      </div>

      {message && (
        <div className="px-3 py-2 text-xs rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
          {message}
        </div>
      )}

      {/* Department Filter */}
      <div className="flex gap-2 flex-wrap">
        {departments.map(d => (
          <button
            key={d.id}
            onClick={() => setSelectedDept(d.id)}
            className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${
              selectedDept === d.id
                ? 'border-emerald-500 dark:border-emerald-400 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400 font-medium'
                : 'border-[#e8e4de] dark:border-[#2a2724] text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210]'
            }`}
          >
            {d.label}
          </button>
        ))}
      </div>

      {/* SOP List */}
      <div className="space-y-2">
        {sops.length === 0 ? (
          <div className="text-center py-16 text-sm text-[#8a8075] dark:text-[#87807a]">
            No SOPs found for this department
          </div>
        ) : (
          sops.map(sop => (
            <div key={sop.id} className="border border-[#e8e4de] dark:border-[#2a2724] rounded-xl bg-white dark:bg-[#1c1917] overflow-hidden transition-all hover:border-[#d6d2cc] dark:hover:border-[#3a3734]">
              {/* SOP Header */}
              <div className="flex items-center justify-between px-4 py-3">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <button
                    onClick={() => setExpandedSop(expandedSop === sop.id ? null : sop.id)}
                    className="text-[#8a8075] dark:text-[#87807a] hover:text-[#1c1917] dark:hover:text-[#f0ece6] transition-colors"
                  >
                    {expandedSop === sop.id ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6] truncate">{sop.name}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                        sop.priority === 1
                          ? 'bg-rose-100 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
                          : sop.priority <= 3
                          ? 'bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300'
                          : 'bg-sky-100 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300'
                      }`}>
                        P{sop.priority}
                      </span>
                      {!sop.enabled && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#f1ede8] dark:bg-[#2a2724] text-[#8a8075] dark:text-[#87807a]">Disabled</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">{sop.departmentId}</span>
                      <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">·</span>
                      <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">{sop.steps.length} steps</span>
                      <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">·</span>
                      <span className="text-[10px] text-[#8a8075] dark:text-[#87807a] capitalize">v{sop.version}</span>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => handleRun(sop.id)}
                  disabled={running === sop.id || !sop.enabled}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-emerald-600 dark:bg-emerald-400 text-white dark:text-[#141210] rounded-lg font-medium hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                >
                  <Play className="size-3" /> {running === sop.id ? 'Running...' : 'Run'}
                </button>
              </div>

              {/* Expanded Steps */}
              {expandedSop === sop.id && (
                <div className="border-t border-[#e8e4de] dark:border-[#2a2724] px-4 py-3 bg-[#f8f6f2]/50 dark:bg-[#141210]/50">
                  <div className="text-xs text-[#57534e] dark:text-[#a8a09a] mb-2">{sop.description}</div>
                  <div className="space-y-1">
                    {sop.steps.map((step, i) => (
                      <div key={step.order} className="flex items-start gap-2.5 text-xs">
                        <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[#e8e4de] dark:bg-[#2a2724] flex items-center justify-center text-[10px] font-medium text-[#57534e] dark:text-[#a8a09a] mt-0.5">
                          {step.order}
                        </span>
                        <div className="flex-1 min-w-0">
                          <span className="text-[#1c1917] dark:text-[#f0ece6]">{step.action}</span>
                          {step.condition && (
                            <span className="ml-1.5 text-[10px] px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300">
                              if {step.condition}
                            </span>
                          )}
                          {step.expectedOutput && (
                            <div className="text-[10px] text-[#8a8075] dark:text-[#87807a] mt-0.5">
                              → {step.expectedOutput}
                            </div>
                          )}
                        </div>
                        {step.tools.length > 0 && (
                          <span className="text-[10px] text-[#8a8075] dark:text-[#87807a] flex-shrink-0">
                            {step.tools.join(', ')}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Recent Executions */}
      {recentExecs.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6] mb-3 flex items-center gap-1.5">
            <Activity className="size-4 text-[#2b6f4c] dark:text-[#4ade80]" />
            Recent Executions
          </h3>
          <div className="space-y-1">
            {recentExecs.map(exec => (
              <div key={exec.id} className="flex items-center justify-between px-3 py-2 rounded-lg bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] text-xs">
                <div className="flex items-center gap-2.5">
                  {statusIcon(exec.status)}
                  <span className="text-[#1c1917] dark:text-[#f0ece6]">{exec.sopName}</span>
                  <span className={`text-[10px] font-medium capitalize ${
                    exec.status === 'completed' ? 'text-emerald-600 dark:text-emerald-400' :
                    exec.status === 'running' ? 'text-blue-600 dark:text-blue-400' :
                    exec.status === 'failed' ? 'text-rose-600 dark:text-rose-400' :
                    'text-amber-600 dark:text-amber-400'
                  }`}>{exec.status}</span>
                </div>
                <div className="flex items-center gap-3 text-[10px] text-[#8a8075] dark:text-[#87807a]">
                  <span>Step {exec.currentStep}/{exec.totalSteps}</span>
                  <span>{new Date(exec.startedAt).toLocaleTimeString()}</span>
                  {exec.error && <span className="text-rose-500">{exec.error}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
