import { X, Settings, Terminal, Key, Database, ScrollText, Brain, Trash2, Copy } from 'lucide-react';
import { useCanvasStore } from './useCanvasStore';
import type { Department } from '../../types';

interface PropertiesPanelProps {
  onOpenDetail: (dept: Department) => void;
}

const TABS = [
  { id: 'prompt', label: 'Prompt', icon: ScrollText },
  { id: 'tools', label: 'Tools', icon: Settings },
  { id: 'keys', label: 'API Keys', icon: Key },
  { id: 'logs', label: 'Logs', icon: Terminal },
  { id: 'memory', label: 'Memory', icon: Database },
] as const;

type TabId = typeof TABS[number]['id'];

export function PropertiesPanel({ onOpenDetail }: PropertiesPanelProps) {
  const selectedAgent = useCanvasStore(s => s.selectedAgent);
  const panelOpen = useCanvasStore(s => s.panelOpen);
  const closePanel = useCanvasStore(s => s.closePanel);

  if (!panelOpen || !selectedAgent) return null;

  const agent = selectedAgent;

  return (
    <div className="absolute right-0 top-0 bottom-0 z-30 w-80 border-l border-[var(--color-border)] bg-[var(--color-surface)] overflow-y-auto shadow-2xl animate-in slide-in-from-right">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--color-border)]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-lg">{agent.icon}</span>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[var(--color-text)] truncate leading-tight">
              {agent.name}
            </div>
            <div className="text-[10px] font-mono text-[var(--color-muted)] truncate">
              {agent.role}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={closePanel}
          className="flex size-6 items-center justify-center rounded-md text-[var(--color-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)] shrink-0"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {/* Status bar */}
      <div className="flex items-center gap-3 px-4 py-2 border-b border-[var(--color-border)] bg-[var(--color-bg)]/50">
        <span className={`flex items-center gap-1.5 text-[11px] font-mono ${
          agent.status === 'active' ? 'text-[var(--color-success)]' :
          agent.status === 'degraded' ? 'text-[var(--color-warning)]' :
          agent.status === 'error' ? 'text-[var(--color-danger)]' :
          'text-[var(--color-muted)]'
        }`}>
          <span className={`size-1.5 rounded-full ${
            agent.status === 'active' ? 'bg-[var(--color-success)] animate-pulse' :
            agent.status === 'degraded' ? 'bg-[var(--color-warning)]' :
            agent.status === 'error' ? 'bg-[var(--color-danger)]' :
            'bg-[var(--color-muted)]'
          }`} />
          {agent.status.charAt(0).toUpperCase() + agent.status.slice(1)}
        </span>
        <span className="text-[11px] font-mono text-[var(--color-muted)]">
          ${agent.costToday.toFixed(2)} today
        </span>
        <span className="text-[11px] font-mono text-[var(--color-muted)]">
          {agent.model.split(' ').slice(0, 2).join(' ')}
        </span>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-[var(--color-border)]">
        {TABS.map(tab => (
          <button
            key={tab.id}
            type="button"
            className="flex items-center gap-1 px-3 py-2 text-[10px] font-mono text-[var(--color-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg)] transition-colors border-r border-[var(--color-border)] last:border-r-0"
          >
            <tab.icon className="size-3" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content (simplified) */}
      <div className="p-4 space-y-4">
        {/* Prompt config */}
        <div>
          <div className="text-[10px] font-bold text-[var(--color-muted)] uppercase tracking-wider mb-2">
            System Prompt
          </div>
          <div className="text-[11px] font-mono text-[var(--color-text-secondary)] bg-[var(--color-bg)] rounded-lg p-3 border border-[var(--color-border)] leading-relaxed">
            {agent.role}
          </div>
        </div>

        {/* Logs */}
        <div>
          <div className="text-[10px] font-bold text-[var(--color-muted)] uppercase tracking-wider mb-2">
            Recent Logs
          </div>
          <div className="space-y-1 max-h-[120px] overflow-y-auto">
            {agent.logs.length > 0 ? (
              agent.logs.slice(-4).reverse().map((log, i) => (
                <div key={i} className="flex items-start gap-1.5 text-[10px] font-mono">
                  <span className={`size-1.5 rounded-full mt-0.5 shrink-0 ${
                    log.type === 'security' ? 'bg-[var(--color-danger)]' :
                    log.type === 'warning' ? 'bg-[var(--color-warning)]' :
                    log.type === 'error' ? 'bg-[var(--color-danger)]' :
                    'bg-[var(--color-muted)]'
                  }`} />
                  <span className="text-[var(--color-muted)]">[{log.timestamp}]</span>
                  <span className="text-[var(--color-text-secondary)]">{log.message}</span>
                </div>
              ))
            ) : (
              <div className="text-[10px] font-mono text-[var(--color-muted)] italic">
                No logs available
              </div>
            )}
          </div>
        </div>

        {/* Quick actions */}
        <div className="flex gap-2 pt-2 border-t border-[var(--color-border)]">
          <button
            type="button"
            onClick={() => onOpenDetail(agent)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-md text-[10px] font-mono bg-[var(--color-accent)]/10 text-[var(--color-accent)] hover:bg-[var(--color-accent)]/20 transition-colors"
          >
            <Brain className="size-3" />
            Full Details
          </button>
          <button
            type="button"
            className="flex items-center gap-1 px-3 py-1.5 rounded-md text-[10px] font-mono text-[var(--color-muted)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)] transition-colors"
          >
            <Copy className="size-3" />
            Duplicate
          </button>
          <button
            type="button"
            className="flex items-center gap-1 px-3 py-1.5 rounded-md text-[10px] font-mono text-[var(--color-danger)] hover:bg-[var(--color-danger)]/10 transition-colors"
          >
            <Trash2 className="size-3" />
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
