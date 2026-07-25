import * as React from 'react';
import { Department, LiveLog, Approval } from './types';
import { api } from './api/client';

import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { MissionControl } from './components/MissionControl';
import { AllDepartments } from './components/AllDepartments';
import { RevenueFinance } from './components/RevenueFinance';
import { KillSwitches } from './components/KillSwitches';
import { SecurityCenter } from './components/SecurityCenter';
import { AuditLogs } from './components/AuditLogs';
import { ModelEvaluation } from './components/ModelEvaluation';
import { FinOpsOverview } from './components/FinOpsOverview';
import CostAnalytics from './components/CostAnalytics';
import GatewayDashboard from './components/GatewayDashboard';
import { SOPList } from './components/SOPList';
import { GovernanceDashboard } from './components/GovernanceDashboard';
import { PriorityDashboard } from './components/PriorityDashboard';
import { EventFeed } from './components/EventFeed';
import { ErrorLog } from './components/ErrorLog';
import { AddDepartmentModal } from './components/AddDepartmentModal';
import { DepartmentDetailModal } from './components/DepartmentDetailModal';
import { SettingsPage } from './components/Settings';
import { DemoModeBanner } from './components/DemoModeBanner';
import { FounderDashboard } from './components/Dashboard/FounderDashboard';
import { OrgChart } from './components/OrgChart';
import { PolicyEngine } from './components/PolicyEngine';
import { ApprovalSystem } from './components/ApprovalSystem';
import { TrustSystem } from './components/TrustSystem';
import { AccountabilityScore } from './components/AccountabilityScore';
import { GrowthArchitect } from './components/GrowthArchitect';
import { PsycheMarketing } from './components/PsycheMarketing';
import { AIInfluencerCreator } from './components/AIInfluencerCreator';
import KnowledgeSystem from './components/KnowledgeSystem';
import { SandboxLab } from './components/SandboxLab';
import { MemorySystem } from './components/MemorySystem';
import { AgentArena } from './components/AgentArena';
import { AppBuilder } from './components/AppBuilder';
import { ChannelGateway } from './components/ChannelGateway';
import { ObservabilityDashboard } from './components/ObservabilityDashboard';
import { HallucinationDashboard } from './components/HallucinationDashboard';
import { ModelLab } from './components/ModelLab';
import { PromptConsole } from './components/PromptConsole';
import { McpSystem } from './components/McpSystem';
import { OrchestratorPage } from './components/OrchestratorPage';
import { DepartmentInstructions } from './components/DepartmentInstructions';
import { ApprovalDashboard } from './components/agents/ApprovalDashboard';
import { AgentHealthDashboard } from './components/AgentHealthDashboard';
import { ReviewBoard } from './components/agents/ReviewBoard';
import { WorkflowComposer } from './components/WorkflowComposer';
import { TasksPage } from './components/TasksPage';

import { ErrorBoundary } from './components/ErrorBoundary';
import { ShieldCheck, Bell, X } from 'lucide-react';
import type { ApprovalRequest } from '../server/approval/types';

function mapNewApprovals(requests: ApprovalRequest[]): Approval[] {
  return requests.map(r => ({
    id: r.id,
    department: r.department,
    risk: (r.riskLevel === 'critical' ? 'HIGH' : (r.riskLevel?.toUpperCase() as 'LOW' | 'MEDIUM' | 'HIGH') ?? 'MEDIUM'),
    action: r.action,
    summary: r.description || '',
    costImpact: `$${r.estimatedCost.toFixed(2)}`,
    confidence: r.confidence,
    details: r.recommendationRationale || '',
    risks: r.risks?.join('\n') || '',
    alternatives: r.alternatives?.join('\n') || '',
    rollbackPlan: r.rollbackPlan || '',
  }));
}

function AppContent() {
  const [departments, setDepartments] = React.useState<Department[]>([]);
  const [approvals, setApprovals] = React.useState<Approval[]>([]);
  const [liveLogs, setLiveLogs] = React.useState<LiveLog[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [demoMode, setDemoMode] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [activeView, setActiveView] = React.useState<string>('dashboard');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = React.useState(false);
  const [isAddDeptModalOpen, setIsAddDeptModalOpen] = React.useState(false);
  const [selectedDetailDept, setSelectedDetailDept] = React.useState<Department | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const toggleSidebar = () => setSidebarCollapsed(s => !s);
  const prevViewRef = React.useRef(activeView);

  const loadData = React.useCallback(async () => {
    try {
      setLoadError(null);
      const [agents, appr, logs, status] = await Promise.all([
        api.agents.list(),
        api.approvalSystem.queue(),
        api.logs.list(),
        api.config.status(),
      ]);
      setDepartments(agents as unknown as Department[]);
      setApprovals(mapNewApprovals(appr.approvals));
      setLiveLogs(logs as unknown as LiveLog[]);
      setDemoMode(status.demoMode ?? !status.anyKeysConfigured);
    } catch (err) {
      console.error('Failed to load data:', err);
      setLoadError(err instanceof Error ? err.message : 'Failed to connect to server');
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  React.useEffect(() => {
    if (prevViewRef.current === 'settings' && activeView !== 'settings') {
      loadData();
    }
    prevViewRef.current = activeView;
  }, [activeView, loadData]);

  const activeAlarms = React.useMemo(() => {
    return departments
      .filter(d => d.status === 'degraded' || d.status === 'error')
      .map(d => ({
        id: `alarm-${d.id}`,
        deptId: d.id,
        title: `${d.name} — Performance Degraded`,
        desc: `Task completion rate is below normal thresholds (${d.progress}% progress).`,
        time: d.lastActionTime,
        severity: 'warning' as 'warning' | 'critical'
      }));
  }, [departments]);

  const handleApprove = async (id: string) => {
    const approval = approvals.find(a => a.id === id);
    if (!approval) return;
    try {
      await api.approvalSystem.approve(id, 'Approved via Mission Control');
      setApprovals(prev => prev.filter(a => a.id !== id));
      setDepartments(prev => prev.map(d =>
        d.name.toUpperCase().includes(approval.department.toUpperCase()) ||
        approval.department.toUpperCase().includes(d.name.toUpperCase())
          ? { ...d, currentTask: approval.action, progress: 0, lastAction: `Executed: ${approval.action}`, lastActionTime: '1s ago' }
          : d
      ));
    } catch (err) {
      console.error('Approve failed:', err);
    }
  };

  const handleReject = async (id: string) => {
    const approval = approvals.find(a => a.id === id);
    if (!approval) return;
    try {
      await api.approvalSystem.reject(id, 'Rejected via Mission Control');
      setApprovals(prev => prev.filter(a => a.id !== id));
    } catch (err) {
      console.error('Reject failed:', err);
    }
  };

  const handlePauseToggle = async (id: string) => {
    try {
      const dept = departments.find(d => d.id === id);
      if (!dept) return;
      if (dept.status === 'paused') {
        await api.killSwitch.revive(id);
      } else {
        await api.killSwitch.pause(id);
      }
      const agents = await api.agents.list();
      setDepartments(agents as unknown as Department[]);
    } catch (err) {
      console.error('Pause toggle failed:', err);
    }
  };

  const handleKillToggle = async (id: string) => {
    try {
      const dept = departments.find(d => d.id === id);
      if (!dept) return;
      if (dept.status === 'killed') {
        await api.killSwitch.revive(id);
      } else {
        await api.killSwitch.kill(id);
      }
      const agents = await api.agents.list();
      setDepartments(agents as unknown as Department[]);
    } catch (err) {
      console.error('Kill toggle failed:', err);
    }
  };

  const handleUpdateConfig = async (id: string, updates: Partial<Department>) => {
    try {
      const updated = await api.agents.update(id, updates as any) as unknown as Department;
      setDepartments(prev => prev.map(d => d.id === id ? updated : d));
    } catch (err) {
      console.error('Update config failed:', err);
    }
  };

  const handleUpdateBudget = (id: string, nextBudget: number) => {
    handleUpdateConfig(id, { dailyBudget: nextBudget });
  };

  const handleCreateDept = async (newDept: Department) => {
    try {
      const created = await api.agents.create(newDept as any) as unknown as Department;
      setDepartments(prev => [created, ...prev]);
      setIsAddDeptModalOpen(false);
    } catch (err) {
      console.error('Create agent failed:', err);
    }
  };

  const handleOpenDeptDetailFromId = (deptId: string) => {
    const matched = departments.find(d => d.id === deptId);
    if (matched) setSelectedDetailDept(matched);
  };

  const handleGlobalPause = async () => {
    try {
      const result = await api.killSwitch.pauseAll();
      const agents = await api.agents.list();
      setDepartments(agents as unknown as Department[]);
    } catch (err) {
      console.error('Global pause failed:', err);
    }
  };

  const handleGlobalRevive = async () => {
    try {
      const result = await api.killSwitch.reviveAll();
      const agents = await api.agents.list();
      setDepartments(agents as unknown as Department[]);
    } catch (err) {
      console.error('Global revive failed:', err);
    }
  };

  const handleGlobalKill = async () => {
    try {
      const result = await api.killSwitch.killAll();
      const agents = await api.agents.list();
      setDepartments(agents as unknown as Department[]);
    } catch (err) {
      console.error('Global kill failed:', err);
    }
  };

  if (isLoading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-[#f8f6f2] dark:bg-[#141210] text-[var(--color-muted)] font-mono text-sm">
        Loading...
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#f8f6f2] dark:bg-[#141210] text-[#1c1917] dark:text-[#f0ece6] antialiased select-none overflow-x-hidden">

      <Header
        departments={departments}
        pendingApprovalsCount={approvals.length}
        alertsCount={activeAlarms.length}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
        onToggleSidebarMobile={() => setIsMobileSidebarOpen(true)}
      />

      <Sidebar
        activeView={activeView}
        onNavigate={setActiveView}
        pendingApprovalsCount={approvals.length}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onOpenAddDeptModal={() => setIsAddDeptModalOpen(true)}
        collapsed={sidebarCollapsed}
        onToggle={toggleSidebar}
      />

      <main className={`pt-20 px-4 sm:px-6 max-w-[1700px] mx-auto min-h-screen pb-20 md:pb-8 transition-all duration-300 ${sidebarCollapsed ? 'md:pl-4' : 'md:pl-64'}`}>

        {loadError && (
          <div className="mb-4 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/20 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
            Cannot reach server: {loadError}. Run <code className="font-mono">npm run dev:all</code> and refresh.
          </div>
        )}

        {demoMode && activeView !== 'settings' && (
          <DemoModeBanner onGoToSettings={() => setActiveView('settings')} />
        )}

        {activeView === 'dashboard' && (
          <ErrorBoundary>
            <FounderDashboard onNavigate={setActiveView} />
          </ErrorBoundary>
        )}

        {activeView === 'mission-control' && (
          <ErrorBoundary>
            <MissionControl
              departments={departments}
              approvals={approvals}
              liveLogs={liveLogs}
              onApprove={handleApprove}
              onReject={handleReject}
              onOpenDeptDetail={handleOpenDeptDetailFromId}
            />
          </ErrorBoundary>
        )}

        {activeView === 'approvals' && (
          <ErrorBoundary>
            <ApprovalSystem />
          </ErrorBoundary>
        )}

        {activeView === 'sops' && (
          <ErrorBoundary>
            <SOPList />
          </ErrorBoundary>
        )}

        {activeView === 'governance' && (
          <ErrorBoundary>
            <GovernanceDashboard />
          </ErrorBoundary>
        )}

        {activeView === 'priority' && (
          <ErrorBoundary>
            <PriorityDashboard />
          </ErrorBoundary>
        )}

        {activeView === 'policy' && (
          <ErrorBoundary>
            <PolicyEngine />
          </ErrorBoundary>
        )}

        {activeView === 'approval-system' && (
          <ErrorBoundary>
            <ApprovalSystem />
          </ErrorBoundary>
        )}

        {activeView === 'events' && (
          <ErrorBoundary>
            <EventFeed />
          </ErrorBoundary>
        )}

        {activeView === 'all-departments' && (
          <ErrorBoundary>
            <AllDepartments
              departments={departments}
              onOpenAddModal={() => setIsAddDeptModalOpen(true)}
              onPauseToggle={handlePauseToggle}
              onKillToggle={handleKillToggle}
              onOpenDetailModal={setSelectedDetailDept}
            />
          </ErrorBoundary>
        )}

        {activeView === 'org-chart' && (
          <ErrorBoundary>
            <OrgChart />
          </ErrorBoundary>
        )}

        {activeView === 'revenue-finance' && (
          <ErrorBoundary>
            <RevenueFinance departments={departments} />
          </ErrorBoundary>
        )}

        {activeView === 'kill-switches' && (
          <ErrorBoundary>
            <KillSwitches
              departments={departments}
              onGlobalPause={handleGlobalPause}
              onGlobalRevive={handleGlobalRevive}
              onGlobalKill={handleGlobalKill}
              onKillToggle={handleKillToggle}
            />
          </ErrorBoundary>
        )}

        {activeView === 'security-center' && (
          <ErrorBoundary>
            <SecurityCenter securityLogs={liveLogs} />
          </ErrorBoundary>
        )}

        {activeView === 'audit-logs' && (
          <ErrorBoundary>
            <AuditLogs auditLogs={liveLogs} />
          </ErrorBoundary>
        )}

        {activeView === 'error-logs' && (
          <ErrorBoundary>
            <ErrorLog logs={liveLogs} />
          </ErrorBoundary>
        )}

        {activeView === 'analytics' && (
          <ErrorBoundary>
            <RevenueFinance departments={departments} />
          </ErrorBoundary>
        )}

        {activeView === 'competitive' && (
          <ErrorBoundary>
            <SecurityCenter securityLogs={liveLogs} />
          </ErrorBoundary>
        )}

        {activeView === 'model-evaluation' && (
          <ErrorBoundary>
            <ModelEvaluation departments={departments} />
          </ErrorBoundary>
        )}

        {activeView === 'finops' && (
          <ErrorBoundary>
            <FinOpsOverview departments={departments} onUpdateBudget={handleUpdateBudget} />
          </ErrorBoundary>
        )}

        {activeView === 'cost-analytics' && (
          <ErrorBoundary>
            <CostAnalytics />
          </ErrorBoundary>
        )}

        {activeView === 'gateway' && (
          <ErrorBoundary>
            <GatewayDashboard />
          </ErrorBoundary>
        )}

        {activeView === 'settings' && (
          <ErrorBoundary>
            <SettingsPage onConfigChange={loadData} />
          </ErrorBoundary>
        )}
        {activeView === 'trust-system' && (
          <ErrorBoundary>
            <TrustSystem />
          </ErrorBoundary>
        )}
        {activeView === 'accountability-score' && (
          <ErrorBoundary>
            <AccountabilityScore />
          </ErrorBoundary>
        )}
        {activeView === 'growth-architect' && (
          <ErrorBoundary>
            <GrowthArchitect />
          </ErrorBoundary>
        )}
        {activeView === 'psyche-marketing' && (
          <ErrorBoundary>
            <PsycheMarketing />
          </ErrorBoundary>
        )}
        {activeView === 'influencer-creator' && (
          <ErrorBoundary>
            <AIInfluencerCreator />
          </ErrorBoundary>
        )}
        {activeView === 'sandbox-lab' && (
          <ErrorBoundary>
            <SandboxLab />
          </ErrorBoundary>
        )}
        {activeView === 'agent-arena' && (
          <ErrorBoundary>
            <AgentArena />
          </ErrorBoundary>
        )}
        {activeView === 'app-builder' && (
          <ErrorBoundary>
            <AppBuilder />
          </ErrorBoundary>
        )}
        {activeView === 'hallucination' && (
          <ErrorBoundary>
            <HallucinationDashboard />
          </ErrorBoundary>
        )}
        {activeView === 'model-lab' && (
          <ErrorBoundary>
            <ModelLab />
          </ErrorBoundary>
        )}
        {activeView === 'prompt-console' && (
          <ErrorBoundary>
            <PromptConsole />
          </ErrorBoundary>
        )}
        {activeView === 'business-brain' && (
          <ErrorBoundary>
            <KnowledgeSystem />
          </ErrorBoundary>
        )}
        {activeView === 'memory' && (
          <ErrorBoundary>
            <MemorySystem />
          </ErrorBoundary>
        )}
        {activeView === 'observability' && (
          <ErrorBoundary>
            <ObservabilityDashboard />
          </ErrorBoundary>
        )}
        {activeView === 'mcp' && (
          <ErrorBoundary>
            <McpSystem />
          </ErrorBoundary>
        )}
        {activeView === 'orchestrator' && (
          <ErrorBoundary>
            <OrchestratorPage />
          </ErrorBoundary>
        )}

        {activeView === 'dept-instructions' && (
          <ErrorBoundary>
            <DepartmentInstructions />
          </ErrorBoundary>
        )}

        {activeView === 'approval-dashboard' && (
          <ErrorBoundary>
            <ApprovalDashboard />
          </ErrorBoundary>
        )}

        {activeView === 'review-board' && (
          <ErrorBoundary>
            <ReviewBoard />
          </ErrorBoundary>
        )}

        {activeView === 'tasks' && (
          <ErrorBoundary>
            <TasksPage />
          </ErrorBoundary>
        )}

        {activeView === 'agent-health' && (
          <ErrorBoundary>
            <AgentHealthDashboard />
          </ErrorBoundary>
        )}

        {activeView === 'multi-channel-gateway' && (
          <ErrorBoundary>
            <ChannelGateway />
          </ErrorBoundary>
        )}
        {activeView === 'workflow-composer' && (
          <ErrorBoundary>
            <WorkflowComposer />
          </ErrorBoundary>
        )}

      </main>

      {isNotificationsOpen && (
        <>
          <div onClick={() => setIsNotificationsOpen(false)} className="fixed inset-0 bg-black/20 backdrop-blur-sm z-50 animate-fadeIn" />
          <div className="fixed top-0 right-0 bottom-0 w-full sm:w-[420px] bg-white dark:bg-[#1c1917] border-l border-[#e8e4de] dark:border-[#2a2724] shadow-xl z-50 p-6 flex flex-col justify-between animate-slideInRight select-none">
            <div>
              <div className="flex items-center justify-between border-b border-[#e8e4de] dark:border-[#2a2724] pb-4 mb-4">
                <span className="font-semibold text-sm text-[#1c1917] dark:text-[#f0ece6] flex items-center gap-1.5">
                  <Bell className="size-4" /> Notifications
                </span>
                <button onClick={() => setIsNotificationsOpen(false)} className="p-1 hover:bg-[#f8f6f2] dark:hover:bg-[#141210] text-[#8a8075] dark:text-[#87807a] hover:text-[#1c1917] dark:hover:text-[#f0ece6] rounded focus:outline-none">
                  <X className="size-4.5" />
                </button>
              </div>
              <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
                {activeAlarms.length === 0 ? (
                  <div className="text-center py-24 text-[#8a8075] dark:text-[#87807a]">
                    <ShieldCheck className="size-10 text-[#2b6f4c] dark:text-[#4ade80] block mx-auto mb-2.5" />
                    <span className="font-medium text-sm text-[#2b6f4c] dark:text-[#4ade80]">All Systems Normal</span>
                    <p className="text-xs mt-1 text-[#8a8075] dark:text-[#87807a]">No degraded agents or active alerts.</p>
                  </div>
                ) : (
                  activeAlarms.map(alarm => (
                    <div key={alarm.id} className={`border p-3.5 rounded-lg bg-[#f8f6f2]/50 dark:bg-[#141210]/50 space-y-2.5 transition-all text-xs ${alarm.severity === 'critical' ? 'border-red-200 dark:border-red-500/30 hover:border-red-400 dark:hover:border-red-500' : 'border-amber-200 dark:border-amber-500/20 hover:border-amber-400 dark:hover:border-amber-500'}`}>
                      <div className="flex items-center justify-between">
                        <span className={`font-medium tracking-tight ${alarm.severity === 'critical' ? 'text-[#dc2626] dark:text-[#ef4444]' : 'text-[#d97706] dark:text-[#fbbf24]'}`}>{alarm.title}</span>
                        <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">{alarm.time}</span>
                      </div>
                      <p className="text-[#57534e] dark:text-[#a8a09a] leading-relaxed">{alarm.desc}</p>
                      <div className="flex justify-end pt-1">
                        <button onClick={() => { setIsNotificationsOpen(false); handleOpenDeptDetailFromId(alarm.deptId); }}
                          className={`text-[10px] font-medium border rounded-lg px-2.5 py-1 select-none focus:outline-none ${alarm.severity === 'critical' ? 'border-red-200 dark:border-red-500/30 text-[#dc2626] dark:text-[#ef4444] hover:bg-red-50 dark:hover:bg-red-950/10' : 'border-amber-200 dark:border-amber-500/20 text-[#d97706] dark:text-[#fbbf24] hover:bg-amber-50 dark:hover:bg-amber-950/10'}`}>
                          View Details →
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="text-[10px] text-[#8a8075] dark:text-[#87807a] text-center border-t border-[#e8e4de] dark:border-[#2a2724] pt-3">
              {activeAlarms.length > 0 ? 'Real-time monitoring active' : 'All systems offline · Awaiting connection'}
            </div>
          </div>
        </>
      )}

      {isAddDeptModalOpen && (
        <AddDepartmentModal onClose={() => setIsAddDeptModalOpen(false)} onCreate={handleCreateDept} />
      )}

      {selectedDetailDept && (
        <DepartmentDetailModal
          dept={selectedDetailDept}
          onClose={() => setSelectedDetailDept(null)}
          onUpdateConfig={handleUpdateConfig}
          onPauseToggle={handlePauseToggle}
          onKillToggle={handleKillToggle}
        />
      )}

    </div>
  );
}

export default function App() {
  return <AppContent />;
}
