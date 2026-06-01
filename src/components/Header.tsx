import * as React from 'react';
import { Shield, Bell, Cpu, AlertTriangle, Menu, Clock, ChevronDown, Building2 } from 'lucide-react';
import { Department } from '../types';
import { useOrg } from '../context/OrgContext';

interface HeaderProps {
  departments: Department[];
  pendingApprovalsCount: number;
  alertsCount: number;
  onOpenNotifications: () => void;
  onToggleSidebarMobile: () => void;
}

export function Header({
  departments,
  pendingApprovalsCount,
  alertsCount,
  onOpenNotifications,
  onToggleSidebarMobile
}: HeaderProps) {
  const { currentOrg, organizations, switchOrg } = useOrg();
  const [orgDropdownOpen, setOrgDropdownOpen] = React.useState(false);
  const orgDropdownRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (orgDropdownRef.current && !orgDropdownRef.current.contains(e.target as Node)) {
        setOrgDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);
  const [currentTime, setCurrentTime] = React.useState('');

  React.useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const dayNames = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
      const day = dayNames[now.getDay()];
      const dateNum = String(now.getDate()).padStart(2, '0');
      const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
      const month = months[now.getMonth()];
      setCurrentTime(`${day} ${dateNum} ${month} ${hours}:${minutes}`);
    };

    updateTime();
    const interval = setInterval(updateTime, 60000);
    return () => clearInterval(interval);
  }, []);

  const totalAgents = departments.length;
  const activeAgents = departments.filter(d => d.status === 'active' || d.status === 'degraded').length;
  const healthScore = totalAgents > 0
    ? Math.round((activeAgents / totalAgents) * 100)
    : 100;

  return (
    <header className="fixed top-0 left-0 right-0 h-16 bg-white/80 dark:bg-[#141210]/80 backdrop-blur-xl border-b border-[#e8e4de] dark:border-[#2a2724] px-4 flex items-center justify-between z-40 select-none">
      
      {/* Left: Brand */}
      <div className="flex items-center gap-3">
        <button 
          onClick={onToggleSidebarMobile}
          className="p-1 text-[#57534e] dark:text-[#a8a09a] hover:text-[#2b6f4c] dark:hover:text-[#4ade80] md:hidden transition-colors"
          type="button"
          aria-label="Toggle navigation drawer"
        >
          <Menu className="size-5" />
        </button>
        <div>
          <div className="flex items-center gap-2 leading-none">
            <span className="font-semibold text-lg text-[#1c1917] dark:text-[#f0ece6] tracking-tight">Command Center</span>
          </div>
        </div>
      </div>

      {/* Center: Org Switcher */}
      <div className="hidden lg:flex items-center gap-4">
        <div className="relative" ref={orgDropdownRef}>
          <button
            onClick={() => setOrgDropdownOpen(!orgDropdownOpen)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#f8f6f2] dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg text-xs text-[#57534e] dark:text-[#a8a09a] hover:text-[#1c1917] dark:hover:text-[#f0ece6] transition-colors"
          >
            <Building2 className="size-3 text-[#2b6f4c] dark:text-[#4ade80]" />
            <span className="max-w-[120px] truncate">{currentOrg?.name || 'Org'}</span>
            <span className="text-[10px] uppercase font-semibold text-[#2b6f4c] dark:text-[#4ade80] ml-0.5">{currentOrg?.plan || 'free'}</span>
            <ChevronDown className="size-3" />
          </button>
          {orgDropdownOpen && (
            <div className="absolute top-full mt-1 left-0 w-52 bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-xl shadow-lg z-50 py-1.5 overflow-hidden">
              {organizations.map(org => (
                <button
                  key={org.id}
                  onClick={() => { switchOrg(org.id); setOrgDropdownOpen(false); }}
                  className={`w-full flex items-center justify-between px-3 py-2 text-xs hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-colors ${
                    org.id === currentOrg?.id ? 'text-[#2b6f4c] dark:text-[#4ade80]' : 'text-[#57534e] dark:text-[#a8a09a]'
                  }`}
                >
                  <span className="truncate">{org.name}</span>
                  <span className="text-[10px] uppercase font-semibold shrink-0">{org.plan}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-[#57534e] dark:text-[#a8a09a]">
          <Clock className="size-3.5" />
          <span className="font-mono">{currentTime || 'Loading...'}</span>
        </div>
      </div>

      {/* Right: Status badges */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Agents count */}
          <div className="flex items-center gap-1.5 bg-[#f8f6f2] dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] px-2.5 py-1 rounded-lg text-xs">
            <Cpu className="size-3 text-[#2b6f4c] dark:text-[#4ade80]" />
            <span className="text-[#1c1917] dark:text-[#f0ece6] font-medium">{activeAgents}/{totalAgents}</span>
            <span className="text-[#57534e] dark:text-[#a8a09a] hidden sm:inline">active</span>
          </div>

          {/* Alerts */}
          <button 
            onClick={onOpenNotifications}
            className={`flex items-center gap-1.5 border px-2.5 py-1 rounded-lg text-xs transition-all active:scale-95 ${
              alertsCount > 0 
                ? 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-500/30 text-[#dc2626] dark:text-[#ef4444]' 
                : 'bg-[#f8f6f2] dark:bg-[#1c1917] border-[#e8e4de] dark:border-[#2a2724] text-[#57534e] dark:text-[#a8a09a]'
            }`}
          >
            <AlertTriangle className={`size-3 ${alertsCount > 0 ? 'animate-bounce' : ''}`} />
            <span>{alertsCount}</span>
          </button>
        </div>

        {/* Health */}
        <div className="hidden sm:flex flex-col w-24 bg-[#f8f6f2] dark:bg-[#1c1917] rounded-lg p-1.5 border border-[#e8e4de] dark:border-[#2a2724]">
          <div className="flex items-center justify-between text-[9px] font-medium text-[#57534e] dark:text-[#a8a09a] px-0.5">
            <span>Health</span>
            <span className="text-[#2b6f4c] dark:text-[#4ade80]">{healthScore}%</span>
          </div>
          <div className="h-1 w-full bg-[#e8e4de] dark:bg-[#2a2724] rounded-full mt-1 overflow-hidden">
            <div 
              className={`h-full rounded-full transition-all duration-1000 bg-[#2b6f4c] dark:bg-[#4ade80]`}
              style={{ width: `${healthScore}%` }}
            />
          </div>
        </div>

      </div>

    </header>
  );
}
