import * as React from 'react';
import { Department, LiveLog, Approval } from './types';

// Custom designed pages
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
import { ApprovalQueue } from './components/ApprovalQueue';
import { ErrorLog } from './components/ErrorLog';
import { AddDepartmentModal } from './components/AddDepartmentModal';
import { DepartmentDetailModal } from './components/DepartmentDetailModal';

// Icons for dynamic slides alerts drawer
import { AlertCircle, ShieldAlert, ShieldCheck, Cpu, Bell, X, RefreshCw, Layers } from 'lucide-react';

export default function App() {
  // Database States
  const [departments, setDepartments] = React.useState<Department[]>([]);
  const [approvals, setApprovals] = React.useState<Approval[]>([]);
  const [liveLogs, setLiveLogs] = React.useState<LiveLog[]>([]);

  // Layout View State
  const [activeView, setActiveView] = React.useState<string>('mission-control');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = React.useState(false);
  
  // Modals Overlay States
  const [isAddDeptModalOpen, setIsAddDeptModalOpen] = React.useState(false);
  const [selectedDetailDept, setSelectedDetailDept] = React.useState<Department | null>(null);

  // Alerts list (derived from degraded departments)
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



  // Global callbacks & state management handlers
  const handleApprove = (id: string) => {
    const approval = approvals.find(a => a.id === id);
    if (!approval) return;
    
    const timeNow = new Date().toTimeString().split(' ')[0];
    const systemLog: LiveLog = {
      timestamp: timeNow,
      department: approval.department,
      message: `✓ Approved: ${approval.action}`,
      type: 'approval',
      color: 'teal'
    };
    
    setLiveLogs(prev => [systemLog, ...prev]);
    setApprovals(prev => prev.filter(a => a.id !== id));

    setDepartments(prev => {
      return prev.map(dept => {
        if (dept.name.toUpperCase().includes(approval.department.toUpperCase()) || approval.department.toUpperCase().includes(dept.name.toUpperCase())) {
          return {
            ...dept,
            currentTask: approval.action,
            progress: 0,
            lastAction: `Executed: ${approval.action}`,
            lastActionTime: '1s ago',
            logs: [
              { timestamp: timeNow, message: `Approved: ${approval.action}`, type: 'info' },
              ...dept.logs
            ]
          };
        }
        return dept;
      });
    });
  };

  const handleReject = (id: string) => {
    const approval = approvals.find(a => a.id === id);
    if (!approval) return;

    const timeNow = new Date().toTimeString().split(' ')[0];
    const systemLog: LiveLog = {
      timestamp: timeNow,
      department: approval.department,
      message: `✗ Rejected: ${approval.action} — overridden`,
      type: 'warning',
      color: 'rose'
    };

    setLiveLogs(prev => [systemLog, ...prev]);
    setApprovals(prev => prev.filter(a => a.id !== id));
  };

  const handlePauseToggle = (id: string) => {
    setDepartments(prev => {
      return prev.map(dept => {
        if (dept.id === id) {
          const nextStatus = dept.status === 'paused' ? 'active' : 'paused';
          const timeNow = new Date().toTimeString().split(' ')[0];
          
          const localLog: LiveLog = {
            timestamp: timeNow,
            department: dept.name,
            message: nextStatus === 'paused' ? 'Agent paused — tasks suspended' : 'Agent resumed — active',
            type: nextStatus === 'paused' ? 'warning' : 'info',
            color: nextStatus === 'paused' ? 'amber' : 'teal'
          };
          setLiveLogs(prev => [localLog, ...prev]);

          return {
            ...dept,
            status: nextStatus,
            logs: [
              { timestamp: timeNow, message: nextStatus === 'paused' ? 'Suspended manually' : 'Resumed manually', type: nextStatus === 'paused' ? 'warning' : 'info' },
              ...dept.logs
            ]
          };
        }
        return dept;
      });
    });
  };

  const handleKillToggle = (id: string) => {
    setDepartments(prev => {
      return prev.map(dept => {
        if (dept.id === id) {
          const nextStatus = dept.status === 'killed' ? 'active' : 'killed';
          const timeNow = new Date().toTimeString().split(' ')[0];

          const localLog: LiveLog = {
            timestamp: timeNow,
            department: dept.name,
            message: nextStatus === 'killed' ? 'Agent terminated — all tasks stopped' : 'Agent rebooted — systems restored',
            type: 'security',
            color: nextStatus === 'killed' ? 'rose' : 'teal'
          };
          setLiveLogs(prev => [localLog, ...prev]);

          return {
            ...dept,
            status: nextStatus,
            progress: nextStatus === 'killed' ? 0 : dept.progress,
            logs: [
              { timestamp: timeNow, message: nextStatus === 'killed' ? 'Emergency shutdown executed' : 'System rebooted', type: nextStatus === 'killed' ? 'error' : 'info' },
              ...dept.logs
            ]
          };
        }
        return dept;
      });
    });
  };

  const handleUpdateConfig = (id: string, updates: Partial<Department>) => {
    setDepartments(prev => {
      return prev.map(dept => {
        if (dept.id === id) {
          const timeNow = new Date().toTimeString().split(' ')[0];
          return {
            ...dept,
            ...updates,
            logs: [
              { timestamp: timeNow, message: 'Configuration updated', type: 'info' },
              ...dept.logs
            ]
          };
        }
        return dept;
      });
    });
  };

  const handleUpdateBudget = (id: string, nextBudget: number) => {
    handleUpdateConfig(id, { dailyBudget: nextBudget });
  };

  const handleCreateDept = (newDept: Department) => {
    setDepartments(prev => [newDept, ...prev]);
    setIsAddDeptModalOpen(false);

    const timeNow = new Date().toTimeString().split(' ')[0];
    const provisionLog: LiveLog = {
      timestamp: timeNow,
      department: newDept.name,
      message: `Agent provisioned: ${newDept.name}`,
      type: 'info',
      color: 'teal'
    };
    setLiveLogs(prev => [provisionLog, ...prev]);
  };

  const handleOpenDeptDetailFromId = (deptId: string) => {
    const matched = departments.find(d => d.id === deptId);
    if (matched) {
      setSelectedDetailDept(matched);
    }
  };

  const handleGlobalPause = () => {
    setDepartments(prev => prev.map(d => d.status === 'active' ? { ...d, status: 'paused' } : d));
    const timeNow = new Date().toTimeString().split(' ')[0];
    setLiveLogs(prev => [
      { timestamp: timeNow, department: 'System', message: '⚠️ All agents paused', type: 'warning', color: 'amber' },
      ...prev
    ]);
  };

  const handleGlobalRevive = () => {
    setDepartments(prev => prev.map(d => d.status === 'paused' || d.status === 'killed' ? { ...d, status: 'active' } : d));
    const timeNow = new Date().toTimeString().split(' ')[0];
    setLiveLogs(prev => [
      { timestamp: timeNow, department: 'System', message: '🟢 All agents resumed', type: 'info', color: 'teal' },
      ...prev
    ]);
  };

  const handleGlobalKill = () => {
    setDepartments(prev => prev.map(d => ({ ...d, status: 'killed', progress: 0 })));
    const timeNow = new Date().toTimeString().split(' ')[0];
    setLiveLogs(prev => [
      { timestamp: timeNow, department: 'System', message: 'All agents terminated — emergency stop', type: 'security', color: 'rose' },
      ...prev
    ]);
  };

  return (
    <div className="relative min-h-screen bg-[#f8f6f2] dark:bg-[#141210] text-[#1c1917] dark:text-[#f0ece6] antialiased select-none overflow-x-hidden">
      
      {/* 1. Header */}
      <Header 
        departments={departments}
        pendingApprovalsCount={approvals.length}
        alertsCount={activeAlarms.length}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
        onToggleSidebarMobile={() => setIsMobileSidebarOpen(true)}
      />

      {/* 2. Sidebar */}
      <Sidebar 
        activeView={activeView}
        onNavigate={setActiveView}
        pendingApprovalsCount={approvals.length}
        isOpenMobile={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        onOpenAddDeptModal={() => setIsAddDeptModalOpen(true)}
      />

      {/* 3. Main Content */}
      <main className="pt-20 md:pl-64 px-4 sm:px-6 max-w-[1700px] mx-auto min-h-screen pb-20 md:pb-8">
        
        {activeView === 'mission-control' && (
          <MissionControl 
            departments={departments}
            approvals={approvals}
            liveLogs={liveLogs}
            onApprove={handleApprove}
            onReject={handleReject}
            onOpenDeptDetail={handleOpenDeptDetailFromId}
          />
        )}

        {activeView === 'approvals' && (
          <div className="space-y-6 pt-2 select-none">
            <div className="border-b border-[#e8e4de] dark:border-[#2a2724] pb-3">
              <h2 className="text-xl font-semibold text-[#1c1917] dark:text-[#f0ece6] tracking-tight flex items-center gap-2">
                Approval Queue
              </h2>
              <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mt-1">Review and authorize agent decisions</p>
            </div>
            
            <ApprovalQueue 
              approvals={approvals}
              departments={departments}
              onApprove={handleApprove}
              onReject={handleReject}
              onOpenDeptDetail={handleOpenDeptDetailFromId}
            />
          </div>
        )}

        {activeView === 'all-departments' && (
          <AllDepartments 
            departments={departments}
            onOpenAddModal={() => setIsAddDeptModalOpen(true)}
            onPauseToggle={handlePauseToggle}
            onKillToggle={handleKillToggle}
            onOpenDetailModal={setSelectedDetailDept}
          />
        )}

        {activeView === 'revenue-finance' && (
          <RevenueFinance departments={departments} />
        )}

        {activeView === 'kill-switches' && (
          <KillSwitches 
            departments={departments}
            onGlobalPause={handleGlobalPause}
            onGlobalRevive={handleGlobalRevive}
            onGlobalKill={handleGlobalKill}
            onKillToggle={handleKillToggle}
          />
        )}

        {activeView === 'security-center' && (
          <SecurityCenter securityLogs={liveLogs} />
        )}

        {activeView === 'audit-logs' && (
          <AuditLogs auditLogs={liveLogs} />
        )}

        {activeView === 'error-logs' && (
          <ErrorLog logs={liveLogs} />
        )}

        {activeView === 'analytics' && (
          <RevenueFinance departments={departments} />
        )}

        {activeView === 'competitive' && (
          <SecurityCenter securityLogs={liveLogs} />
        )}

        {activeView === 'model-evaluation' && (
          <ModelEvaluation departments={departments} />
        )}

        {activeView === 'finops' && (
          <FinOpsOverview 
            departments={departments} 
            onUpdateBudget={handleUpdateBudget} 
          />
        )}

      </main>

      {/* 4. Notifications Drawer */}
      {isNotificationsOpen && (
        <>
          <div 
            onClick={() => setIsNotificationsOpen(false)}
            className="fixed inset-0 bg-black/20 backdrop-blur-sm z-50 animate-fadeIn"
          />
          <div className="fixed top-0 right-0 bottom-0 w-full sm:w-[420px] bg-white dark:bg-[#1c1917] border-l border-[#e8e4de] dark:border-[#2a2724] shadow-xl z-50 p-6 flex flex-col justify-between animate-slideInRight select-none">
            
            <div>
              <div className="flex items-center justify-between border-b border-[#e8e4de] dark:border-[#2a2724] pb-4 mb-4">
                <span className="font-semibold text-sm text-[#1c1917] dark:text-[#f0ece6] flex items-center gap-1.5">
                  <Bell className="size-4" /> Notifications
                </span>
                <button 
                  onClick={() => setIsNotificationsOpen(false)}
                  className="p-1 hover:bg-[#f8f6f2] dark:hover:bg-[#141210] text-[#8a8075] dark:text-[#87807a] hover:text-[#1c1917] dark:hover:text-[#f0ece6] rounded focus:outline-none"
                >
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
                  activeAlarms.map((alarm) => (
                    <div 
                      key={alarm.id} 
                      className={`border p-3.5 rounded-lg bg-[#f8f6f2]/50 dark:bg-[#141210]/50 space-y-2.5 transition-all text-xs ${
                        alarm.severity === 'critical' ? 'border-red-200 dark:border-red-500/30 hover:border-red-400 dark:hover:border-red-500' : 'border-amber-200 dark:border-amber-500/20 hover:border-amber-400 dark:hover:border-amber-500'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`font-medium tracking-tight ${alarm.severity === 'critical' ? 'text-[#dc2626] dark:text-[#ef4444]' : 'text-[#d97706] dark:text-[#fbbf24]'}`}>
                          {alarm.title}
                        </span>
                        <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">{alarm.time}</span>
                      </div>
                      <p className="text-[#57534e] dark:text-[#a8a09a] leading-relaxed">{alarm.desc}</p>
                      
                      <div className="flex justify-end pt-1">
                        <button
                          onClick={() => {
                            setIsNotificationsOpen(false);
                            handleOpenDeptDetailFromId(alarm.deptId);
                          }}
                          className={`text-[10px] font-medium border rounded-lg px-2.5 py-1 select-none focus:outline-none ${
                            alarm.severity === 'critical' 
                              ? 'border-red-200 dark:border-red-500/30 text-[#dc2626] dark:text-[#ef4444] hover:bg-red-50 dark:hover:bg-red-950/10' 
                              : 'border-amber-200 dark:border-amber-500/20 text-[#d97706] dark:text-[#fbbf24] hover:bg-amber-50 dark:hover:bg-amber-950/10'
                          }`}
                        >
                          View Details →
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="text-[10px] text-[#8a8075] dark:text-[#87807a] text-center border-t border-[#e8e4de] dark:border-[#2a2724] pt-3">
              Real-time monitoring active
            </div>

          </div>
        </>
      )}

      {/* 5. Add Agent Modal */}
      {isAddDeptModalOpen && (
        <AddDepartmentModal 
          onClose={() => setIsAddDeptModalOpen(false)}
          onCreate={handleCreateDept}
        />
      )}

      {/* 6. Detail Modal */}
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
