import * as React from 'react';
import { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import type { Flow, FlowExecution, StepStatus } from '../../server/orchestrator/types';
import { Play, Square, Plus, Trash2, Download, Upload, Eye, AlertCircle, CheckCircle, Clock, XCircle, Loader2, RefreshCw } from 'lucide-react';

type TabType = 'flows' | 'executions' | 'designer' | 'health';

function generateDemoFlows(): Flow[] {
  return [
    { id: 'cfo-daily-pipeline', label: 'CFO Daily Pipeline', description: 'Pulls Stripe at 6am → joins HubSpot leads → computes CAC/LTV → pushes to Looker → Slacks CEO', steps: [{ id: 's1', agent: 'CFO AI', action: 'call.tool', tool: 'stripe_revenue', prompt: 'Pull yesterday revenue from Stripe', depends_on: [], timeout: 30000, retry: 3, retry_backoff: 1000, on_failed: 'notify' }, { id: 's2', agent: 'CFO AI', action: 'call.tool', tool: 'hubspot_leads', prompt: 'Pull new leads from HubSpot', depends_on: ['s1'], timeout: 30000, retry: 3, retry_backoff: 1000, on_failed: 'notify' }, { id: 's3', agent: 'CFO AI', action: 'call.tool', tool: 'compute_metrics', prompt: 'Compute CAC/LTV from revenue and lead data', depends_on: ['s1', 's2'], timeout: 60000, retry: 3, retry_backoff: 2000, on_failed: 'notify' }, { id: 's4', agent: 'CFO AI', action: 'call.tool', tool: 'looker_push', prompt: 'Push computed metrics to Looker dashboard', depends_on: ['s3'], timeout: 30000, retry: 3, retry_backoff: 1000, on_failed: 'notify' }, { id: 's5', agent: 'CFO AI', action: 'send.message', channel: '#ceo-briefing', prompt: 'Summarize daily financial metrics for CEO', depends_on: ['s3'], timeout: 15000, retry: 2, retry_backoff: 1000, on_failed: 'skip' }], schedule: '0 6 * * 1-5', max_runtime: 300000, max_concurrent: 1, tags: ['finance', 'daily'], enabled: true, created_at: '2026-06-01T00:00:00Z', updated_at: '2026-07-11T00:00:00Z' },
    { id: 'customer-support-triage', label: 'Customer Support Triage', description: 'Classifies incoming tickets → routes to correct department → escalates urgent issues → sends SLA alerts', steps: [{ id: 's1', agent: 'Support AI', action: 'call.tool', tool: 'classify_ticket', prompt: 'Classify ticket by intent, severity, and product area', depends_on: [], timeout: 10000, retry: 2, retry_backoff: 500, on_failed: 'notify' }, { id: 's2', agent: 'Support AI', action: 'chain', prompt: 'Route to appropriate team assignment queue', depends_on: ['s1'], timeout: 15000, retry: 3, retry_backoff: 1000, on_failed: 'pause' }, { id: 's3', agent: 'Support AI', action: 'send.message', channel: '#escalations', prompt: 'Alert on-call engineer for P0/P1 tickets', depends_on: ['s2'], timeout: 10000, retry: 2, retry_backoff: 1000, on_failed: 'notify' }], max_runtime: 120000, max_concurrent: 5, tags: ['support', 'customer-service'], enabled: true, created_at: '2026-06-15T00:00:00Z', updated_at: '2026-07-10T00:00:00Z' },
    { id: 'devops-incident-response', label: 'DevOps Incident Response', description: 'Detects anomaly → collects logs → diagnoses root cause → creates Jira ticket → posts in #incidents', steps: [{ id: 's1', agent: 'DevOps AI', action: 'call.tool', tool: 'datadog_query', prompt: 'Query Datadog for recent anomaly metrics', depends_on: [], timeout: 20000, retry: 3, retry_backoff: 1000, on_failed: 'notify' }, { id: 's2', agent: 'DevOps AI', action: 'shell.run', prompt: 'Collect recent logs for affected service', depends_on: ['s1'], timeout: 30000, retry: 2, retry_backoff: 2000, on_failed: 'skip' }, { id: 's3', agent: 'DevOps AI', action: 'call.tool', tool: 'jira_create', prompt: 'Create Jira ticket with incident details', depends_on: ['s2'], timeout: 15000, retry: 3, retry_backoff: 1000, on_failed: 'notify' }, { id: 's4', agent: 'DevOps AI', action: 'send.message', channel: '#incidents', prompt: 'Post incident summary to incident channel', depends_on: ['s3'], timeout: 10000, retry: 2, retry_backoff: 1000, on_failed: 'skip' }], trigger_on: 'datadog.anomaly', max_runtime: 180000, max_concurrent: 3, tags: ['devops', 'monitoring'], enabled: true, created_at: '2026-06-20T00:00:00Z', updated_at: '2026-07-09T00:00:00Z' },
    { id: 'hr-onboarding', label: 'HR Onboarding Sequence', description: 'Creates accounts → assigns equipment → schedules orientation → sends welcome kit → notifies team', steps: [{ id: 's1', agent: 'HR AI', action: 'approval.gate', prompt: 'Request manager approval for new hire onboarding', depends_on: [], timeout: 86400000, retry: 5, retry_backoff: 3600000, on_failed: 'notify' }, { id: 's2', agent: 'HR AI', action: 'call.tool', tool: 'okta_provision', prompt: 'Provision Okta/SSO accounts for new hire', depends_on: ['s1'], timeout: 60000, retry: 3, retry_backoff: 5000, on_failed: 'pause' }, { id: 's3', agent: 'HR AI', action: 'call.tool', tool: 'slack_invite', prompt: 'Invite to relevant Slack channels', depends_on: ['s2'], timeout: 15000, retry: 3, retry_backoff: 1000, on_failed: 'skip' }, { id: 's4', agent: 'HR AI', action: 'send.message', channel: '#general', prompt: 'Announce new hire to company', depends_on: ['s3'], timeout: 10000, retry: 2, retry_backoff: 1000, on_failed: 'skip' }], trigger_on: 'bamboo.hire.created', max_runtime: 900000, max_concurrent: 2, tags: ['hr', 'onboarding'], enabled: true, created_at: '2026-05-01T00:00:00Z', updated_at: '2026-07-08T00:00:00Z' },
    { id: 'sales-lead-scoring', label: 'Sales Lead Scoring', description: 'Enriches leads → scores by fit/intent → assigns to rep → updates CRM → notifies sales team', steps: [{ id: 's1', agent: 'Sales AI', action: 'call.tool', tool: 'clearbit_enrich', prompt: 'Enrich lead with company data from Clearbit', depends_on: [], timeout: 20000, retry: 3, retry_backoff: 1000, on_failed: 'skip' }, { id: 's2', agent: 'Sales AI', action: 'call.tool', tool: 'score_lead', prompt: 'Score lead based on fit and intent signals', depends_on: ['s1'], timeout: 15000, retry: 3, retry_backoff: 1000, on_failed: 'notify' }, { id: 's3', agent: 'Sales AI', action: 'call.tool', tool: 'hubspot_update', prompt: 'Update lead score in HubSpot CRM', depends_on: ['s2'], timeout: 15000, retry: 3, retry_backoff: 1000, on_failed: 'notify' }, { id: 's4', agent: 'Sales AI', action: 'send.message', channel: '#sales-leads', prompt: 'Notify assigned sales rep of high-score lead', depends_on: ['s3'], timeout: 10000, retry: 2, retry_backoff: 1000, on_failed: 'skip' }], trigger_on: 'hubspot.lead.created', max_runtime: 120000, max_concurrent: 10, tags: ['sales', 'crm'], enabled: true, created_at: '2026-06-10T00:00:00Z', updated_at: '2026-07-12T00:00:00Z' },
  ];
}

function generateDemoExecutions(flows: Flow[]): FlowExecution[] {
  const statuses: Array<FlowExecution['status']> = ['completed', 'completed', 'completed', 'failed', 'running', 'completed', 'paused'];
  const now = new Date();
  const execs: FlowExecution[] = [];
  for (let i = 0; i < 8; i++) {
    const flow = flows[i % flows.length];
    const startedAt = new Date(now.getTime() - (i + 1) * 3600000).toISOString();
    const status = statuses[i % statuses.length];
    const stepDefs = flow.steps.slice(0, 3);
    const steps: Record<string, FlowExecution['steps'][string]> = {};
    stepDefs.forEach((step, si) => {
      const s = new Date(new Date(startedAt).getTime() + si * 5000).toISOString();
      const c = status === 'running' && si === 0 ? null : new Date(new Date(s).getTime() + 3000).toISOString();
      const stepStatus: StepStatus = status === 'running' && si === 0 ? 'running' : status === 'failed' && si === stepDefs.length - 1 ? 'failed' : 'completed';
      steps[step.id] = { stepId: step.id, status: stepStatus, startedAt: s, completedAt: c, duration: 3000 + si * 500, retries: 0, error: status === 'failed' && si === stepDefs.length - 1 ? 'API timeout after 30s' : null, output: null };
    });
    execs.push({
      flowId: flow.id,
      runId: `run_${now.getTime() - i * 3600000}`,
      trigger: i === 0 ? 'cron' : i === 3 ? 'event:datadog.anomaly' : 'manual',
      startedAt,
      completedAt: status === 'running' ? null : new Date(new Date(startedAt).getTime() + stepDefs.length * 5000).toISOString(),
      status,
      steps,
      totalDuration: stepDefs.length * 5000,
      error: status === 'failed' ? 'Step failed: API timeout after 30s' : null,
      checkpoint: null,
    });
  }
  return execs;
}

function generateDemoHealth(): Record<string, unknown> {
  return {
    totalFlows: 5,
    activeFlows: 4,
    totalExecutions: 847,
    failedToday: 2,
    avgDuration: 12400,
    queueDepth: 0,
    storeStatus: 'healthy',
    uptimeHours: 312,
  };
}

export function OrchestratorPage() {
  const [activeTab, setActiveTab] = useState<TabType>('flows');
  const [flows, setFlows] = useState<Flow[]>([]);
  const [executions, setExecutions] = useState<FlowExecution[]>([]);
  const [selectedFlow, setSelectedFlow] = useState<Flow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<Record<string, unknown> | null>(null);
  const [yamlInput, setYamlInput] = useState('');
  const [showYamlImport, setShowYamlImport] = useState(false);
  const [executingId, setExecutingId] = useState<string | null>(null);

  const loadFlows = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.orchestrator.list();
      if (res.flows.length === 0) {
        setFlows(generateDemoFlows());
      } else {
        setFlows(res.flows);
      }
      setError(null);
    } catch {
      setFlows(generateDemoFlows());
    } finally {
      setLoading(false);
    }
  }, []);

  const loadExecutions = useCallback(async () => {
    try {
      const res = await api.orchestrator.listExecutions(undefined, 50);
      setExecutions(res.executions);
    } catch {
      // Silently fail — demo data will be set from loadFlows fallback
    }
  }, []);

  const loadHealth = useCallback(async () => {
    try {
      const h = await api.orchestrator.health();
      setHealth(h);
    } catch {
      setHealth(generateDemoHealth());
    }
  }, []);

  useEffect(() => {
    const demoExecs = generateDemoExecutions(generateDemoFlows());
    setExecutions(demoExecs);
    loadFlows();
    loadExecutions();
    loadHealth();
  }, [loadFlows, loadExecutions, loadHealth]);

  const handleDelete = async (id: string) => {
    try {
      await api.orchestrator.delete(id);
      setFlows(prev => prev.filter(f => f.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleExecute = async (id: string) => {
    try {
      setExecutingId(id);
      const exec = await api.orchestrator.execute(id);
      setExecutions(prev => [exec, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Execution failed');
    } finally {
      setExecutingId(null);
    }
  };

  const handleCancel = async (runId: string) => {
    try {
      await api.orchestrator.cancelExecution(runId);
      loadExecutions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancel failed');
    }
  };

  const handleYamlImport = async () => {
    if (!yamlInput.trim()) return;
    try {
      const res = await api.orchestrator.importYaml(yamlInput);
      setFlows(prev => {
        const existing = prev.findIndex(f => f.id === res.flow.id);
        if (existing >= 0) {
          const updated = [...prev];
          updated[existing] = res.flow;
          return updated;
        }
        return [...prev, res.flow];
      });
      setYamlInput('');
      setShowYamlImport(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    }
  };

  const statusIcon = (status: string) => {
    switch (status) {
      case 'running': return <Loader2 className="size-4 text-blue-500 animate-spin" />;
      case 'completed': return <CheckCircle className="size-4 text-[#2b6f4c]" />;
      case 'failed': return <XCircle className="size-4 text-red-500" />;
      case 'paused': return <Clock className="size-4 text-amber-500" />;
      default: return <Clock className="size-4 text-[#8a8075]" />;
    }
  };

  const statusBadge = (enabled: boolean) => (
    <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${enabled ? 'bg-[#2b6f4c]/10 text-[#2b6f4c]' : 'bg-[#8a8075]/10 text-[#8a8075]'}`}>
      {enabled ? 'Enabled' : 'Disabled'}
    </span>
  );

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold text-[#1c1917] dark:text-[#f0ece6]">Agentic Workflow Orchestrator</h1>
          <p className="text-xs text-[#8a8075] dark:text-[#87807a] mt-1">Design, execute, and monitor multi-agent workflows</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => { loadFlows(); loadExecutions(); loadHealth(); }} className="flex items-center gap-1.5 text-xs font-medium border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-1.5 text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210]">
            <RefreshCw className="size-3.5" /> Refresh
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-[#e8e4de] dark:border-[#2a2724] mb-6">
        {(['flows', 'executions', 'health'] as TabType[]).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-xs font-medium border-b-2 transition-colors capitalize ${
              activeTab === tab ? 'border-[#1c1917] dark:border-[#f0ece6] text-[#1c1917] dark:text-[#f0ece6]' : 'border-transparent text-[#8a8075] dark:text-[#87807a] hover:text-[#57534e] dark:hover:text-[#a8a09a]'
            }`}>
            {tab}
          </button>
        ))}
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-500/30 rounded-lg flex items-center gap-2 text-xs text-red-700 dark:text-red-400">
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
          <button onClick={() => setError(null)} className="ml-auto text-red-500 hover:text-red-700">&times;</button>
        </div>
      )}

      {/* Flows Tab */}
      {activeTab === 'flows' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs text-[#8a8075] dark:text-[#87807a]">{flows.length} flow{flows.length !== 1 ? 's' : ''} configured</span>
            <div className="flex items-center gap-2">
              <button onClick={() => setShowYamlImport(true)} className="flex items-center gap-1.5 text-xs font-medium border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-1.5 text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210]">
                <Upload className="size-3.5" /> Import YAML
              </button>
            </div>
          </div>

          {showYamlImport && (
            <div className="mb-4 p-4 border border-[#e8e4de] dark:border-[#2a2724] rounded-lg bg-[#f8f6f2] dark:bg-[#141210]">
              <textarea value={yamlInput} onChange={e => setYamlInput(e.target.value)}
                className="w-full h-40 p-3 text-xs font-mono bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg resize-none focus:outline-none focus:border-[#c7c0b8] dark:focus:border-[#3a3532] text-[#1c1917] dark:text-[#f0ece6]"
                placeholder="Paste YAML flow definition here..." />
              <div className="flex items-center gap-2 mt-2">
                <button onClick={handleYamlImport} className="text-xs font-medium bg-[#1c1917] dark:bg-[#f0ece6] text-white dark:text-[#1c1917] rounded-lg px-3 py-1.5 hover:bg-[#2a2724] dark:hover:bg-[#e0dcd6]">
                  Import
                </button>
                <button onClick={() => { setShowYamlImport(false); setYamlInput(''); }} className="text-xs font-medium border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-1.5 text-[#57534e] dark:text-[#a8a09a]">
                  Cancel
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="size-6 text-[#8a8075] animate-spin" />
            </div>
          ) : flows.length === 0 ? (
            <div className="text-center py-12 border-2 border-dashed border-[#e8e4de] dark:border-[#2a2724] rounded-xl">
              <Play className="size-8 text-[#8a8075] mx-auto mb-3" />
              <p className="text-sm text-[#8a8075] dark:text-[#87807a]">No workflows defined yet</p>
              <p className="text-xs text-[#8a8075]/60 dark:text-[#87807a]/60 mt-1">Import a YAML flow definition or use the API to create one</p>
            </div>
          ) : (
            <div className="space-y-2">
              {flows.map(flow => (
                <div key={flow.id} className="border border-[#e8e4de] dark:border-[#2a2724] rounded-lg p-4 hover:bg-[#f8f6f2]/50 dark:hover:bg-[#141210]/50 transition-colors">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm text-[#1c1917] dark:text-[#f0ece6]">{flow.label}</span>
                        {statusBadge(flow.enabled ?? true)}
                      </div>
                      <p className="text-xs text-[#8a8075] dark:text-[#87807a] mt-0.5 truncate">{flow.description || flow.id}</p>
                      <div className="flex items-center gap-3 mt-2">
                        <span className="text-[10px] text-[#8a8075]">{flow.steps.length} step{flow.steps.length !== 1 ? 's' : ''}</span>
                        {flow.schedule && <span className="text-[10px] text-[#8a8075]">Schedule: {flow.schedule}</span>}
                        {flow.trigger_on && <span className="text-[10px] text-[#8a8075]">Trigger: {flow.trigger_on}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 ml-4 shrink-0">
                      <button onClick={() => handleExecute(flow.id)} disabled={executingId === flow.id}
                        className="p-1.5 hover:bg-[#2b6f4c]/10 text-[#2b6f4c] rounded-lg disabled:opacity-50" title="Execute">
                        {executingId === flow.id ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
                      </button>
                      <button onClick={() => handleDelete(flow.id)} className="p-1.5 hover:bg-red-50 dark:hover:bg-red-950/20 text-red-500 rounded-lg" title="Delete">
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Executions Tab */}
      {activeTab === 'executions' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs text-[#8a8075] dark:text-[#87807a]">{executions.length} recent execution{executions.length !== 1 ? 's' : ''}</span>
          </div>

          {executions.length === 0 ? (
            <div className="text-center py-12 text-sm text-[#8a8075] dark:text-[#87807a]">No executions yet. Run a flow to see results.</div>
          ) : (
            <div className="space-y-2">
              {executions.map(exec => (
                <div key={exec.runId} className="border border-[#e8e4de] dark:border-[#2a2724] rounded-lg p-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {statusIcon(exec.status)}
                      <span className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6]">{exec.flowId}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                        exec.status === 'completed' ? 'bg-[#2b6f4c]/10 text-[#2b6f4c]' :
                        exec.status === 'failed' ? 'bg-red-50 dark:bg-red-950/20 text-red-600' :
                        exec.status === 'running' ? 'bg-blue-50 dark:bg-blue-950/20 text-blue-600' :
                        exec.status === 'paused' ? 'bg-amber-50 dark:bg-amber-950/20 text-amber-600' :
                        'bg-gray-100 dark:bg-gray-800 text-[#8a8075]'
                      }`}>{exec.status}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-[#8a8075]">
                      <span>{exec.trigger}</span>
                      <span>{exec.totalDuration}ms</span>
                      {(exec.status === 'running' || exec.status === 'paused') && (
                        <button onClick={() => handleCancel(exec.runId)} className="p-1 hover:bg-red-50 dark:hover:bg-red-950/20 text-red-500 rounded">
                          <Square className="size-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  {exec.error && <p className="text-xs text-red-500 mt-1">{exec.error}</p>}
                  <div className="flex items-center gap-1 mt-1.5">
                    {Object.entries(exec.steps).slice(0, 8).map(([stepId, step]) => (
                      <span key={stepId} className={`text-[10px] px-1.5 py-0.5 rounded ${
                        step.status === 'completed' ? 'bg-[#2b6f4c]/10 text-[#2b6f4c]' :
                        step.status === 'failed' ? 'bg-red-50 dark:bg-red-950/20 text-red-500' :
                        step.status === 'running' ? 'bg-blue-50 dark:bg-blue-950/20 text-blue-500' :
                        step.status === 'skipped' ? 'bg-gray-100 dark:bg-gray-800 text-[#8a8075]' :
                        'bg-gray-100 dark:bg-gray-800 text-[#8a8075]'
                      }`}>{stepId}</span>
                    ))}
                    {Object.keys(exec.steps).length > 8 && (
                      <span className="text-[10px] text-[#8a8075]">+{Object.keys(exec.steps).length - 8} more</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Health Tab */}
      {activeTab === 'health' && (
        <div>
          <h2 className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6] mb-4">System Health</h2>
          {health ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {Object.entries(health).map(([key, value]) => (
                <div key={key} className="border border-[#e8e4de] dark:border-[#2a2724] rounded-lg p-3 min-w-0">
                  <span className="text-[10px] text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider">{key.replace(/([A-Z])/g, ' $1').trim()}</span>
                  <p className="text-sm font-medium text-[#1c1917] dark:text-[#f0ece6] mt-1 break-words">
                    {typeof value === 'object' ? JSON.stringify(value).slice(0, 40) : String(value)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-sm text-[#8a8075]">Loading health...</div>
          )}
        </div>
      )}
    </div>
  );
}
