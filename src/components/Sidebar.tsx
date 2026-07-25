import * as React from 'react';
import {
  Home, DollarSign, LayoutGrid, Cpu, CheckSquare,
  Power, CreditCard, BarChart3, ShieldAlert, FlaskConical,
  Shield, FileText, AlertTriangle, Plus, Settings as SettingsIcon, X, LogOut, ChevronRight,
  ChevronLeft, PanelLeftOpen, Scale, Gavel, Radio,   LayoutDashboard, GitBranch, ScrollText, UserCheck,
  TrendingUp, Brain, Beaker, Microscope, Activity, Terminal, Plug, BookOpen, Swords, MessageSquare, Kanban,
} from 'lucide-react';

interface SidebarProps {
  activeView: string;
  onNavigate: (view: string) => void;
  pendingApprovalsCount: number;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  onOpenAddDeptModal: () => void;
  collapsed?: boolean;
  onToggle?: () => void;
}

interface SidebarContentProps {
  activeView: string;
  pendingApprovalsCount: number;
  onNavigate: (view: string) => void;
  onCloseMobile: () => void;
  onOpenAddDeptModal: () => void;
}

const NAV_SECTIONS = [
  {
    title: 'OVERVIEW',
    items: [
      { id: 'dashboard', label: 'Founder Dashboard', icon: LayoutDashboard },
      { id: 'mission-control', label: 'Mission Control', icon: Home },
      { id: 'revenue-finance', label: 'Revenue & Finance', icon: DollarSign },
      { id: 'all-departments', label: 'All Agents', icon: LayoutGrid },
      { id: 'org-chart', label: 'Org Chart', icon: GitBranch },
    ]
  },
  {
    title: 'OPERATIONS',
    items: [
      { id: 'approvals', label: 'Approval System', icon: UserCheck },
      { id: 'approval-dashboard', label: 'Approval Dashboard', icon: ShieldAlert },
      { id: 'review-board', label: 'Review Board', icon: Kanban },
      { id: 'tasks', label: 'Task Board', icon: Kanban },
      { id: 'sops', label: 'SOP Engine', icon: FileText },
      { id: 'governance', label: 'Governance', icon: Shield },
      { id: 'priority', label: 'Priority System', icon: Gavel },
      { id: 'policy', label: 'Policy Engine', icon: ScrollText },
      { id: 'dept-instructions', label: 'AI Instructions', icon: BookOpen },
      { id: 'trust-system', label: 'Trust System', icon: Shield },
      { id: 'agent-health', label: 'Agent Health', icon: Activity },
      { id: 'events', label: 'Event Feed', icon: Radio },
      { id: 'kill-switches', label: 'Emergency Controls', icon: Power, isCritical: true },
      { id: 'finops', label: 'Costs & Budgets', icon: CreditCard },
      { id: 'cost-analytics', label: 'Cost Analytics', icon: BarChart3 },
      { id: 'gateway', label: 'API Gateway', icon: Terminal },
      { id: 'multi-channel-gateway', label: 'Multi-Channel Gateway', icon: MessageSquare },
      { id: 'workflow-composer', label: 'Workflow Composer', icon: GitBranch },
    ]
  },
  {
    title: 'INTELLIGENCE',
    items: [
      { id: 'growth-architect', label: 'Growth Architect', icon: TrendingUp },
      { id: 'accountability-score', label: 'Accountability Score', icon: BarChart3 },
      { id: 'analytics', label: 'Analytics', icon: BarChart3 },
      { id: 'competitive', label: 'Competitive Intel', icon: ShieldAlert },
      { id: 'model-evaluation', label: 'Model Evaluation', icon: FlaskConical },
      { id: 'sandbox-lab', label: 'Sandbox Lab', icon: Beaker },
      { id: 'agent-arena', label: 'Agent Arena', icon: Swords },
      { id: 'hallucination', label: 'Hallucination Guard', icon: AlertTriangle },
      { id: 'model-lab', label: 'Model Lab', icon: Microscope },
      { id: 'business-brain', label: 'Business Brain', icon: Brain },
      { id: 'memory', label: 'AI Memory System', icon: Brain },
      { id: 'observability', label: 'Observability', icon: Activity },
      { id: 'prompt-console', label: 'Prompt Console', icon: Terminal },
      { id: 'app-builder', label: 'App Builder', icon: LayoutDashboard },
    ]
  },
  {
    title: 'AGENT INTELLIGENCE & AUTONOMY',
    items: [
      { id: 'mcp', label: 'MCP Servers', icon: Plug },
      { id: 'orchestrator', label: 'Workflow Orchestrator', icon: GitBranch },
    ]
  },
  {
    title: 'SECURITY',
    items: [
      { id: 'security-center', label: 'Security Center', icon: Shield },
      { id: 'audit-logs', label: 'Audit Logs', icon: FileText },
      { id: 'error-logs', label: 'Error Logs', icon: AlertTriangle, isCritical: true },
    ]
  },
  {
    title: 'SETTINGS',
    items: [
      { id: 'settings', label: 'Settings', icon: SettingsIcon },
    ]
  }
];

function SidebarContent({
  activeView,
  pendingApprovalsCount,
  onNavigate,
  onCloseMobile,
  onOpenAddDeptModal
}: SidebarContentProps) {

  const handleNavClick = (id: string) => {
    onNavigate(id);
    onCloseMobile();
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#1c1917] border-r border-[#e8e4de] dark:border-[#2a2724] select-none font-sans relative">
      
      {/* Brand header */}
      <div className="p-4 border-b border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2]/50 dark:bg-[#141210]/50 flex items-center gap-2.5">
        <img src="/logo-shield.png" alt="AethOS Logo" className="size-8 object-contain" />
        <div>
          <div className="text-xs font-semibold text-[#2b6f4c] dark:text-[#4ade80] tracking-tight">
            AethOS
          </div>
          <div className="text-[10px] text-[#57534e] dark:text-[#a8a09a] mt-0.5">
            Self-Sovereign AI OS
          </div>
        </div>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {NAV_SECTIONS.map((sect) => (
          <div key={sect.title}>
            <div className="px-3 text-[10px] font-semibold text-[#8a8075] dark:text-[#87807a] tracking-wider uppercase mb-2">
              {sect.title}
            </div>
            <div className="space-y-0.5">
              {sect.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                const badge = item.id === 'approvals' ? pendingApprovalsCount : undefined;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition-all focus:outline-none ${
                      isActive 
                        ? 'text-[#2b6f4c] dark:text-[#4ade80] bg-[#2b6f4c]/5 dark:bg-[#4ade80]/5 font-medium -translate-y-px shadow-sm border-b-2 border-[#2b6f4c]/60 dark:border-[#4ade80]/60' 
                        : item.isCritical
                          ? 'hover:text-[#dc2626] dark:hover:text-[#ef4444] hover:bg-red-50 dark:hover:bg-red-950/10 text-[#57534e] dark:text-[#a8a09a] translate-y-0'
                          : 'hover:text-[#1c1917] dark:hover:text-[#f0ece6] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] text-[#57534e] dark:text-[#a8a09a] translate-y-0'
                    } border-b-2 border-transparent`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="relative inline-flex items-center justify-center">
                        <Icon className={`size-4 ${
                          isActive 
                            ? 'text-[#2b6f4c] dark:text-[#4ade80]' 
                            : item.isCritical 
                              ? 'text-[#dc2626] dark:text-[#ef4444]' 
                              : 'text-[#8a8075] dark:text-[#87807a]'
                        }`} />
                        {isActive && (
                          <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 size-1 rounded-full bg-[#2b6f4c] dark:bg-[#4ade80]" />
                        )}
                      </div>
                      <span>{item.label}</span>
                    </div>

                    {badge !== undefined && badge > 0 && (
                      <span className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-500/30 text-[#dc2626] dark:text-[#ef4444] text-[10px] font-medium px-1.5 py-0.5 rounded-full">
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2]/50 dark:bg-[#141210]/50">
        <button
          onClick={() => {
            onOpenAddDeptModal();
            onCloseMobile();
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 border border-[#2b6f4c]/30 dark:border-[#4ade80]/30 hover:border-[#2b6f4c] dark:hover:border-[#4ade80] bg-transparent hover:bg-[#2b6f4c]/5 dark:hover:bg-[#4ade80]/5 text-[#2b6f4c] dark:text-[#4ade80] rounded-lg text-sm font-medium transition-all active:scale-95"
        >
          <Plus className="size-4" />
          <span>Add Agent</span>
        </button>

        <div className="mt-3 flex items-center justify-between text-[10px] text-[#57534e] dark:text-[#a8a09a]">
          <span>Sanju Hardy</span>
          <span className="size-1.5 rounded-full bg-[#2b6f4c] dark:bg-[#4ade80]" />
        </div>
      </div>

    </div>
  );
}

export function Sidebar({
  activeView,
  onNavigate,
  pendingApprovalsCount,
  isOpenMobile,
  onCloseMobile,
  onOpenAddDeptModal,
  collapsed,
  onToggle
}: SidebarProps) {

  return (
    <>
      {/* Desktop */}
      <aside className={`hidden md:block fixed top-16 left-0 bottom-0 w-60 z-30 transition-transform duration-300 ${collapsed ? '-translate-x-full' : 'translate-x-0'}`}>
        <SidebarContent
          activeView={activeView}
          pendingApprovalsCount={pendingApprovalsCount}
          onNavigate={onNavigate}
          onCloseMobile={onCloseMobile}
          onOpenAddDeptModal={onOpenAddDeptModal}
        />
        {/* Toggle handle — always visible on right edge */}
        <button
          onClick={onToggle}
          className="absolute top-20 -right-3 z-50 size-6 flex items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface-solid)] text-[var(--color-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-accent)] shadow-sm transition-all cursor-pointer"
          title={collapsed ? 'Show sidebar' : 'Hide sidebar'}
        >
          {collapsed ? <ChevronRight className="size-3.5" /> : <ChevronLeft className="size-3.5" />}
        </button>
      </aside>

      {/* Mobile drawer */}
      <div 
        className={`fixed inset-y-0 left-0 w-64 z-50 transform transition-transform duration-300 md:hidden ${
          isOpenMobile ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="relative h-full">
          <button 
            type="button"
            onClick={onCloseMobile}
            className="absolute top-4 right-4 text-[#57534e] dark:text-[#a8a09a] hover:text-[#2b6f4c] dark:hover:text-[#4ade80] z-50 p-1"
          >
            <X className="size-5" />
          </button>
          <SidebarContent
            activeView={activeView}
            pendingApprovalsCount={pendingApprovalsCount}
            onNavigate={onNavigate}
            onCloseMobile={onCloseMobile}
            onOpenAddDeptModal={onOpenAddDeptModal}
          />
        </div>
      </div>

      {/* Overlay */}
      {isOpenMobile && (
        <div 
          onClick={onCloseMobile}
          className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40 md:hidden"
        />
      )}

      {/* Mobile bottom nav */}
      <nav className="fixed bottom-0 left-0 right-0 h-16 bg-white dark:bg-[#1c1917] border-t border-[#e8e4de] dark:border-[#2a2724] grid grid-cols-5 md:hidden z-30 px-1 py-1 text-[10px] text-[#8a8075] dark:text-[#87807a]">
        <button 
          onClick={() => onNavigate('dashboard')}
          className={`flex flex-col items-center justify-center gap-1 ${activeView === 'dashboard' ? 'text-[#2b6f4c] dark:text-[#4ade80]' : ''}`}
        >
          <LayoutDashboard className="size-4.5" />
          <span>Dashboard</span>
        </button>
        <button 
          onClick={() => onNavigate('all-departments')}
          className={`flex flex-col items-center justify-center gap-1 ${activeView === 'all-departments' ? 'text-[#2b6f4c] dark:text-[#4ade80]' : ''}`}
        >
          <LayoutGrid className="size-4.5" />
          <span>Agents</span>
        </button>
        <button 
          onClick={() => onNavigate('approvals')}
          className={`flex flex-col items-center justify-center gap-1 relative ${activeView === 'approvals' ? 'text-[#2b6f4c] dark:text-[#4ade80]' : ''}`}
        >
          <CheckSquare className="size-4.5" />
          <span>Approvals</span>
          {pendingApprovalsCount > 0 && (
            <span className="absolute top-1.5 right-4 size-2 rounded-full bg-[#dc2626] dark:bg-[#ef4444] animate-ping" />
          )}
        </button>
        <button 
          onClick={() => onNavigate('revenue-finance')}
          className={`flex flex-col items-center justify-center gap-1 ${activeView === 'revenue-finance' ? 'text-[#2b6f4c] dark:text-[#4ade80]' : ''}`}
        >
          <DollarSign className="size-4.5" />
          <span>Finance</span>
        </button>
        <button 
          onClick={() => onNavigate('kill-switches')}
          className={`flex flex-col items-center justify-center gap-1 ${activeView === 'kill-switches' ? 'text-[#dc2626] dark:text-[#ef4444]' : ''}`}
        >
          <Power className="size-4.5" />
          <span>Emergency</span>
        </button>
      </nav>
    </>
  );
}
