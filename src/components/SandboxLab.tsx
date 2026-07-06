import * as React from 'react';
import { api } from '../api/client';
import {
  Beaker, FlaskConical, AlertTriangle, CheckCircle, XCircle, Clock,
  RotateCcw, Play, Shield, DollarSign, ArrowRight, RefreshCw,
  Search, Filter, Plus, Loader2, Zap, TrendingUp, Activity,
} from 'lucide-react';

type Experiment = import('../../server/sandbox/types').Experiment;
type SandboxSummary = import('../../server/sandbox/types').SandboxSummary;
type SandboxAgentState = import('../../server/sandbox/types').SandboxAgentState;
type CreateExperiment = import('../../server/sandbox/types').CreateExperiment;

const STAGE_BADGES: Record<string, string> = {
  observation: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400',
  hypothesis: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300',
  sandbox_test: 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300',
  safety_validation: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300',
  cost_validation: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300',
  founder_approval: 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300',
  controlled_rollout: 'bg-cyan-100 dark:bg-cyan-900/30 text-cyan-700 dark:text-cyan-300',
  verified: 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300',
};

const STATUS_ICONS: Record<string, React.ReactNode> = {
  draft: <Clock className="size-4 text-gray-400" />,
  in_sandbox: <Loader2 className="size-4 text-purple-500 animate-spin" />,
  in_safety: <Shield className="size-4 text-amber-500" />,
  in_cost: <DollarSign className="size-4 text-emerald-500" />,
  awaiting_approval: <Clock className="size-4 text-orange-500" />,
  approved: <CheckCircle className="size-4 text-emerald-500" />,
  rejected: <XCircle className="size-4 text-red-500" />,
  in_rollout: <Activity className="size-4 text-cyan-500" />,
  rolled_back: <RotateCcw className="size-4 text-red-500" />,
  verified: <CheckCircle className="size-4 text-emerald-500" />,
  failed: <AlertTriangle className="size-4 text-red-500" />,
  system_error: <AlertTriangle className="size-4 text-red-500" />,
  cancelled: <XCircle className="size-4 text-gray-400" />,
};

export function SandboxLab() {
  const [experiments, setExperiments] = React.useState<Experiment[]>([]);
  const [summary, setSummary] = React.useState<SandboxSummary | null>(null);
  const [agentStates, setAgentStates] = React.useState<SandboxAgentState[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [selectedExp, setSelectedExp] = React.useState<Experiment | null>(null);
  const [showCreateForm, setShowCreateForm] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState<string>('');
  const [agentFilter, setAgentFilter] = React.useState<string>('');
  const [actionMsg, setActionMsg] = React.useState<string | null>(null);

  const loadData = React.useCallback(async () => {
    try {
      setLoading(true);
      const params: { agentId?: string; status?: string } = {};
      if (agentFilter) params.agentId = agentFilter;
      if (statusFilter) params.status = statusFilter;
      const [expRes, sumRes, agentRes] = await Promise.all([
        api.sandbox.list(params),
        api.sandbox.summary(),
        api.sandbox.agents(),
      ]);
      setExperiments(expRes.experiments);
      setSummary(sumRes);
      setAgentStates(agentRes.agents);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Failed to load sandbox data');
    } finally {
      setLoading(false);
    }
  }, [agentFilter, statusFilter]);

  React.useEffect(() => { loadData(); }, [loadData]);

  const showAction = (msg: string) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(null), 3000);
  };

  const handleCreate = async (data: CreateExperiment) => {
    try {
      const res = await api.sandbox.fullPipeline(data);
      if (res.errors.length > 0) {
        showAction(`Experiment failed: ${res.errors.join('; ')}`);
      } else {
        showAction('Experiment created and submitted to pipeline');
      }
      loadData();
      setShowCreateForm(false);
    } catch (err: any) {
      showAction(`Error: ${err?.message || 'Failed'}`);
    }
  };

  const handleStageAction = async (exp: Experiment, action: string) => {
    try {
      let res;
      switch (action) {
        case 'run-sandbox': res = await api.sandbox.runSandbox(exp.id); break;
        case 'validate-safety': res = await api.sandbox.validateSafety(exp.id); break;
        case 'validate-cost': res = await api.sandbox.validateCost(exp.id); break;
        case 'approve': res = await api.sandbox.approve(exp.id, 'founder'); break;
        case 'reject':
          const reason = prompt('Rejection reason:');
          if (!reason) return;
          res = await api.sandbox.reject(exp.id, reason);
          break;
        case 'cancel': res = await api.sandbox.cancel(exp.id); break;
        default: return;
      }
      showAction(`${action}: completed`);
      loadData();
    } catch (err: any) {
      showAction(`Action failed: ${err?.message || 'Unknown'}`);
    }
  };

  if (loading && experiments.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="size-8 text-emerald-500 animate-spin" />
      </div>
    );
  }

  if (error && experiments.length === 0) {
    return (
      <div className="p-8 text-center">
        <AlertTriangle className="size-12 text-red-400 mx-auto mb-4" />
        <p className="text-red-600 dark:text-red-400">{error}</p>
        <button onClick={loadData} className="mt-4 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors cursor-pointer">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {actionMsg && (
        <div className="fixed top-4 right-4 z-50 bg-emerald-100 dark:bg-emerald-900/50 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 px-4 py-2 rounded-lg shadow-lg text-sm animate-pulse">
          {actionMsg}
        </div>
      )}

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Beaker className="size-6 text-emerald-600 dark:text-emerald-400" />
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Sandbox Lab</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCreateForm(true)}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-medium transition-colors cursor-pointer"
          >
            <Plus className="size-4" />
            New Experiment
          </button>
          <button
            onClick={loadData}
            className="p-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="size-4" />
          </button>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
          <StatCard label="Total" value={summary.totalExperiments} icon={<FlaskConical className="size-4" />} color="text-blue-600 dark:text-blue-400" />
          <StatCard label="Active" value={summary.activeExperiments} icon={<Loader2 className="size-4" />} color="text-purple-600 dark:text-purple-400" />
          <StatCard label="Pending Approval" value={summary.pendingApproval} icon={<Clock className="size-4" />} color="text-orange-600 dark:text-orange-400" />
          <StatCard label="Today" value={summary.experimentsToday} icon={<Activity className="size-4" />} color="text-cyan-600 dark:text-cyan-400" />
          <StatCard label="Pass Rate" value={`${summary.passRate}%`} icon={<TrendingUp className="size-4" />} color="text-emerald-600 dark:text-emerald-400" />
          <StatCard label="Savings" value={`$${summary.totalSavingsFound}`} icon={<DollarSign className="size-4" />} color="text-emerald-600 dark:text-emerald-400" />
        </div>
      )}

      {showCreateForm && (
        <CreateExperimentForm
          onSubmit={handleCreate}
          onCancel={() => setShowCreateForm(false)}
        />
      )}

      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-gray-400" />
          <input
            type="text"
            placeholder="Filter by agent ID..."
            value={agentFilter}
            onChange={e => setAgentFilter(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-emerald-500 cursor-pointer"
        >
          <option value="">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="in_sandbox">In Sandbox</option>
          <option value="in_safety">In Safety</option>
          <option value="in_cost">In Cost</option>
          <option value="awaiting_approval">Awaiting Approval</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="in_rollout">In Rollout</option>
          <option value="verified">Verified</option>
          <option value="failed">Failed</option>
          <option value="rolled_back">Rolled Back</option>
        </select>
        <Filter
          className="size-4 text-gray-400"
          onClick={() => { setAgentFilter(''); setStatusFilter(''); }}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2">
          {experiments.length === 0 ? (
            <div className="text-center py-12 text-gray-500 dark:text-gray-400">
              <Beaker className="size-12 mx-auto mb-3 text-gray-300 dark:text-gray-600" />
              <p>No experiments found. Create one to get started.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {experiments.map(exp => (
                <button
                  key={exp.id}
                  onClick={() => setSelectedExp(selectedExp?.id === exp.id ? null : exp)}
                  className={`w-full text-left p-3 rounded-lg border transition-all cursor-pointer ${
                    selectedExp?.id === exp.id
                      ? 'border-emerald-400 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-950/20'
                      : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/50 hover:border-gray-300 dark:hover:border-gray-600'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      {STATUS_ICONS[exp.status] || <Clock className="size-4 text-gray-400" />}
                      <span className="font-medium text-sm text-gray-900 dark:text-gray-100 truncate">{exp.name}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${STAGE_BADGES[exp.stage] || ''}`}>
                        {exp.stage.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <span>{exp.agentId}</span>
                      <span>{new Date(exp.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                  {exp.hypothesis && (
                    <div className="mt-1.5 text-xs text-gray-500 dark:text-gray-400 truncate">
                      {exp.hypothesis.control} → {exp.hypothesis.variant} ({exp.hypothesis.predictedLiftPct > 0 ? '+' : ''}{exp.hypothesis.predictedLiftPct}%)
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3">
          {selectedExp ? (
            <ExperimentDetail
              exp={selectedExp}
              onAction={handleStageAction}
              onClose={() => setSelectedExp(null)}
            />
          ) : (
            <AgentStatesCard states={agentStates} />
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, icon, color }: { label: string; value: string | number; icon: React.ReactNode; color: string }) {
  return (
    <div className="bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-lg p-3">
      <div className="flex items-center gap-2 mb-1">
        <span className={color}>{icon}</span>
        <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">{label}</span>
      </div>
      <div className="text-lg font-bold text-gray-900 dark:text-gray-100">{value}</div>
    </div>
  );
}

function ExperimentDetail({ exp, onAction, onClose }: {
  exp: Experiment;
  onAction: (exp: Experiment, action: string) => void;
  onClose: () => void;
}) {
  return (
    <div className="bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm text-gray-900 dark:text-gray-100 truncate">{exp.name}</h3>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 cursor-pointer">✕</button>
      </div>

      <div className="text-xs space-y-1 text-gray-600 dark:text-gray-400">
        <p><span className="font-medium text-gray-700 dark:text-gray-300">Agent:</span> {exp.agentId}</p>
        <p><span className="font-medium text-gray-700 dark:text-gray-300">Status:</span> {exp.status.replace(/_/g, ' ')}</p>
        <p><span className="font-medium text-gray-700 dark:text-gray-300">Stage:</span> {exp.stage.replace(/_/g, ' ')}</p>
        <p><span className="font-medium text-gray-700 dark:text-gray-300">Created:</span> {new Date(exp.createdAt).toLocaleString()}</p>
      </div>

      {exp.hypothesis && (
        <div className="bg-gray-50 dark:bg-gray-900/50 rounded p-2 text-xs space-y-1">
          <p className="font-medium text-gray-700 dark:text-gray-300">Hypothesis</p>
          <p className="text-gray-600 dark:text-gray-400">Control: {exp.hypothesis.control}</p>
          <p className="text-gray-600 dark:text-gray-400">Variant: {exp.hypothesis.variant}</p>
          <p className="text-gray-600 dark:text-gray-400">Metric: {exp.hypothesis.successMetric} | Lift: {exp.hypothesis.predictedLiftPct > 0 ? '+' : ''}{exp.hypothesis.predictedLiftPct}%</p>
          <p className="text-gray-600 dark:text-gray-400">Cost Budget: ${exp.hypothesis.costBudget}</p>
        </div>
      )}

      {exp.sandboxResult && (
        <div className="bg-purple-50 dark:bg-purple-950/20 rounded p-2 text-xs space-y-1">
          <p className="font-medium text-purple-700 dark:text-purple-300">Sandbox Result</p>
          <p className="text-purple-600 dark:text-purple-400">Lift: {exp.sandboxResult.liftPct > 0 ? '+' : ''}{exp.sandboxResult.liftPct}% | Confidence: {exp.sandboxResult.confidence}%</p>
          <p className="text-purple-600 dark:text-purple-400">Cost: ${exp.sandboxResult.cost} | Samples: {exp.sandboxResult.sampleSize}</p>
        </div>
      )}

      {exp.safetyResult && (
        <div className={`rounded p-2 text-xs space-y-1 ${exp.safetyResult.passed ? 'bg-amber-50 dark:bg-amber-950/20' : 'bg-red-50 dark:bg-red-950/20'}`}>
          <p className="font-medium text-amber-700 dark:text-amber-300">Safety Validation</p>
          <p className={exp.safetyResult.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
            {exp.safetyResult.passed ? '✅ Passed' : '❌ Failed'} — Score: {exp.safetyResult.safetyScore}/10
          </p>
          {exp.safetyResult.violations.length > 0 && (
            <div className="mt-1 space-y-0.5">
              {exp.safetyResult.violations.map((v, i) => (
                <p key={i} className="text-red-600 dark:text-red-400">{v.policyName}: {v.reason}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {exp.costResult && (
        <div className="bg-emerald-50 dark:bg-emerald-950/20 rounded p-2 text-xs space-y-1">
          <p className="font-medium text-emerald-700 dark:text-emerald-300">Cost Validation</p>
          <p className={exp.costResult.passed ? 'text-emerald-600' : 'text-red-600'}>
            {exp.costResult.passed ? '✅ Passed' : '❌ Failed'} — ${exp.costResult.projectedMonthlyCost}/mo projected
          </p>
          <p className="text-emerald-600 dark:text-emerald-400">Available: ${exp.costResult.availableBudget} | Remaining: ${exp.costResult.remainingAfter}</p>
        </div>
      )}

      {exp.approval && (
        <div className="bg-orange-50 dark:bg-orange-950/20 rounded p-2 text-xs space-y-1">
          <p className="font-medium text-orange-700 dark:text-orange-300">Approval: {exp.approval.status.replace(/_/g, ' ')}</p>
          {exp.approval.approvedBy && <p className="text-orange-600 dark:text-orange-400">By: {exp.approval.approvedBy}</p>}
          {exp.approval.rejectionReason && <p className="text-red-600 dark:text-red-400">Reason: {exp.approval.rejectionReason}</p>}
        </div>
      )}

      {exp.rollout && (
        <div className="bg-cyan-50 dark:bg-cyan-950/20 rounded p-2 text-xs space-y-1">
          <p className="font-medium text-cyan-700 dark:text-cyan-300">Rollout: {exp.rollout.status}</p>
          {exp.rollout.currentStage && <p className="text-cyan-600 dark:text-cyan-400">Stage: {exp.rollout.currentStage}</p>}
          {exp.rollout.steps.map((step, i) => (
            <p key={i} className="text-cyan-600 dark:text-cyan-400">
              {step.stage} ({step.trafficPct}%): {step.status}
              {step.metrics.successMetric !== undefined && ` — Metric: ${step.metrics.successMetric}`}
            </p>
          ))}
        </div>
      )}

      {exp.errorLog.length > 0 && (
        <div className="bg-red-50 dark:bg-red-950/20 rounded p-2 text-xs space-y-0.5">
          <p className="font-medium text-red-700 dark:text-red-300">Warnings/Errors</p>
          {exp.errorLog.map((err, i) => (
            <p key={i} className="text-red-600 dark:text-red-400">• {err}</p>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        {exp.status === 'draft' && (
          <ActionButton label="Run Sandbox" icon={<Play className="size-3" />} onClick={() => onAction(exp, 'run-sandbox')} color="bg-purple-600 hover:bg-purple-700" />
        )}
        {(exp.status === 'in_safety' || exp.status === 'in_sandbox') && (
          <ActionButton label="Validate Safety" icon={<Shield className="size-3" />} onClick={() => onAction(exp, 'validate-safety')} color="bg-amber-600 hover:bg-amber-700" />
        )}
        {exp.status === 'in_cost' && (
          <ActionButton label="Validate Cost" icon={<DollarSign className="size-3" />} onClick={() => onAction(exp, 'validate-cost')} color="bg-emerald-600 hover:bg-emerald-700" />
        )}
        {exp.status === 'awaiting_approval' && (
          <>
            <ActionButton label="Approve" icon={<CheckCircle className="size-3" />} onClick={() => onAction(exp, 'approve')} color="bg-emerald-600 hover:bg-emerald-700" />
            <ActionButton label="Reject" icon={<XCircle className="size-3" />} onClick={() => onAction(exp, 'reject')} color="bg-red-600 hover:bg-red-700" />
          </>
        )}
        {['draft', 'in_sandbox', 'in_safety', 'in_cost', 'awaiting_approval'].includes(exp.status) && (
          <ActionButton label="Cancel" icon={<XCircle className="size-3" />} onClick={() => onAction(exp, 'cancel')} color="bg-gray-500 hover:bg-gray-600" />
        )}
      </div>
    </div>
  );
}

function ActionButton({ label, icon, onClick, color }: { label: string; icon: React.ReactNode; onClick: () => void; color: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 text-white text-xs font-medium rounded-md transition-all cursor-pointer ${color}`}
    >
      {icon}
      {label}
    </button>
  );
}

function AgentStatesCard({ states }: { states: SandboxAgentState[] }) {
  const blocked = states.filter(s => s.accessLevel === 'blocked' || s.accessLevel === 'permanently_blocked');
  const constrained = states.filter(s => s.accessLevel === 'constrained');

  return (
    <div className="bg-white dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-3">
      <h3 className="font-semibold text-sm text-gray-900 dark:text-gray-100">Agent Access Levels</h3>
      {states.length === 0 ? (
        <p className="text-xs text-gray-500">No agents have used the sandbox yet.</p>
      ) : (
        <div className="space-y-1.5 max-h-64 overflow-y-auto">
          {states.map(s => (
            <div key={s.agentId} className="flex items-center justify-between text-xs py-1 border-b border-gray-100 dark:border-gray-700/50 last:border-0">
              <span className="font-medium text-gray-700 dark:text-gray-300 truncate">{s.agentId}</span>
              <div className="flex items-center gap-2">
                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                  s.accessLevel === 'full' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' :
                  s.accessLevel === 'constrained' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' :
                  'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                }`}>
                  {s.accessLevel}
                </span>
                <span className="text-gray-400">{s.experimentsToday}/{s.dailyQuota}</span>
              </div>
            </div>
          ))}
        </div>
      )}
      {(blocked.length > 0 || constrained.length > 0) && (
        <div className="text-[10px] text-gray-500 space-y-0.5">
          {blocked.length > 0 && <p className="text-red-500">⚠ {blocked.length} agent(s) blocked</p>}
          {constrained.length > 0 && <p className="text-amber-500">⚠ {constrained.length} agent(s) constrained</p>}
        </div>
      )}
    </div>
  );
}

function CreateExperimentForm({ onSubmit, onCancel }: {
  onSubmit: (data: CreateExperiment) => void;
  onCancel: () => void;
}) {
  const [agentId, setAgentId] = React.useState('');
  const [name, setName] = React.useState('');
  const [control, setControl] = React.useState('');
  const [variant, setVariant] = React.useState('');
  const [successMetric, setSuccessMetric] = React.useState('');
  const [predictedLiftPct, setPredictedLiftPct] = React.useState(5);
  const [duration, setDuration] = React.useState('7 days');
  const [costBudget, setCostBudget] = React.useState(0.05);
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentId || !name || !control || !variant || !successMetric) return;
    setSubmitting(true);
    try {
      await onSubmit({
        agentId,
        name,
        description: '',
        hypothesis: {
          agentId,
          control,
          variant,
          successMetric,
          predictedLiftPct,
          duration,
          costBudget,
        },
        tags: [],
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white dark:bg-gray-800/50 border border-emerald-300 dark:border-emerald-700 rounded-lg p-4 space-y-3">
      <h3 className="font-semibold text-sm text-gray-900 dark:text-gray-100 flex items-center gap-2">
        <Zap className="size-4 text-emerald-500" />
        New Experiment
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <input placeholder="Agent ID" value={agentId} onChange={e => setAgentId(e.target.value)} required
          className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
        <input placeholder="Experiment Name" value={name} onChange={e => setName(e.target.value)} required
          className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
        <input placeholder="Control (current behavior)" value={control} onChange={e => setControl(e.target.value)} required
          className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 col-span-2" />
        <input placeholder="Variant (proposed change)" value={variant} onChange={e => setVariant(e.target.value)} required
          className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 col-span-2" />
        <input placeholder="Success Metric (e.g., ROAS, CTR, uptime)" value={successMetric} onChange={e => setSuccessMetric(e.target.value)} required
          className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 col-span-2" />
        <div>
          <label className="block text-xs text-gray-500 mb-1">Predicted Lift (%)</label>
          <input type="number" step="0.1" value={predictedLiftPct} onChange={e => setPredictedLiftPct(Number(e.target.value))}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Cost Budget ($)</label>
          <input type="number" step="0.01" value={costBudget} onChange={e => setCostBudget(Number(e.target.value))}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100" />
        </div>
        <input placeholder="Duration (e.g., 7 days, 30 days)" value={duration} onChange={e => setDuration(e.target.value)}
          className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 col-span-2" />
      </div>
      <div className="flex items-center gap-2 justify-end">
        <button type="button" onClick={onCancel}
          className="px-4 py-2 text-xs font-medium text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 cursor-pointer">
          Cancel
        </button>
        <button type="submit" disabled={submitting}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-400 text-white text-xs font-medium rounded-lg transition-colors cursor-pointer flex items-center gap-1.5">
          {submitting && <Loader2 className="size-3 animate-spin" />}
          Submit Experiment
        </button>
      </div>
    </form>
  );
}
