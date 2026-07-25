import * as React from 'react';
import { api } from '../api/client';
import type { Task, TaskStatus } from '../../server/tasks/types';
import { Loader2 } from 'lucide-react';

const STATUS_COLUMNS: { key: TaskStatus; label: string; color: string }[] = [
  { key: 'pending_approval', label: 'Pending Approval', color: 'border-yellow-400' },
  { key: 'next_up', label: 'Next Up', color: 'border-blue-400' },
  { key: 'in_progress', label: 'In Progress', color: 'border-indigo-400' },
  { key: 'blocked', label: 'Blocked', color: 'border-red-400' },
  { key: 'done', label: 'Done', color: 'border-green-400' },
];

const PRIORITY_COLORS: Record<string, string> = {
  critical: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  high: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300',
  medium: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  low: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400',
};

const PRIORITY_ORDER = ['critical', 'high', 'medium', 'low'] as const;

export function TasksPage() {
  const [tasks, setTasks] = React.useState<Task[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [newTitle, setNewTitle] = React.useState('');
  const [draggedTask, setDraggedTask] = React.useState<string | null>(null);
  const [filterPriority, setFilterPriority] = React.useState<string>('');
  const [filterSearch, setFilterSearch] = React.useState('');

  const loadTasks = React.useCallback(async () => {
    try {
      setError(null);
      const params: Record<string, string | boolean | number | undefined> = {};
      if (filterPriority) params.priority = filterPriority;
      if (filterSearch) params.search = filterSearch;
      params.limit = 200;
      const result = await api.tasks.list(params);
      setTasks(result.tasks);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  }, [filterPriority, filterSearch]);

  React.useEffect(() => { loadTasks(); }, [loadTasks]);

  const handleCreate = async () => {
    if (!newTitle.trim()) return;
    try {
      await api.tasks.create({ title: newTitle.trim() });
      setNewTitle('');
      loadTasks();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to create task');
    }
  };

  const handleStatusChange = async (taskId: string, newStatus: TaskStatus) => {
    try {
      await api.tasks.update(taskId, { status: newStatus });
      loadTasks();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to update task');
    }
  };

  const handleApprove = async (taskId: string) => {
    try {
      await api.tasks.approve([taskId]);
      loadTasks();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to approve task');
    }
  };

  const handleDelete = async (taskId: string) => {
    try {
      await api.tasks.delete(taskId);
      loadTasks();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to delete task');
    }
  };

  const handleDragStart = (taskId: string) => setDraggedTask(taskId);
  const handleDragOver = (e: React.DragEvent) => e.preventDefault();
  const handleDrop = async (newStatus: TaskStatus) => {
    if (!draggedTask) return;
    await handleStatusChange(draggedTask, newStatus);
    setDraggedTask(null);
  };

  const getColumnTasks = (status: TaskStatus) =>
    tasks.filter(t => t.status === status)
      .sort((a, b) => b.priorityScore - a.priorityScore);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-[#1c1917] dark:text-[#f0ece6]">Tasks</h1>
        <div className="flex items-center gap-3">
          <select
            value={filterPriority}
            onChange={e => setFilterPriority(e.target.value)}
            className="text-xs border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] text-[#57534e] dark:text-[#a8a09a] rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#2b6f4c]"
          >
            <option value="">All Priorities</option>
            {PRIORITY_ORDER.map(p => (
              <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Search tasks..."
            value={filterSearch}
            onChange={e => setFilterSearch(e.target.value)}
            className="text-xs border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] text-[#57534e] dark:text-[#a8a09a] rounded-lg px-2.5 py-1.5 w-40 focus:outline-none focus:ring-1 focus:ring-[#2b6f4c] placeholder:text-[#8a8075] dark:placeholder:text-[#87807a]"
          />
        </div>
      </div>

      {error && (
        <div className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/20 px-3 py-2 rounded-lg border border-red-200 dark:border-red-500/30">
          {error}
        </div>
      )}

      <div className="flex gap-2">
        <input
          type="text"
          value={newTitle}
          onChange={e => setNewTitle(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleCreate()}
          placeholder="New task title..."
          className="flex-1 text-sm border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] text-[#1c1917] dark:text-[#f0ece6] rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-[#2b6f4c] placeholder:text-[#8a8075] dark:placeholder:text-[#87807a]"
        />
        <button
          onClick={handleCreate}
          className="text-sm px-4 py-2 bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] font-medium rounded-lg hover:bg-[#1f5a3d] dark:hover:bg-[#3bc86a] transition-colors"
        >
          Add Task
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="size-6 animate-spin text-[#8a8075] dark:text-[#87807a]" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {STATUS_COLUMNS.map(col => (
            <div
              key={col.key}
              onDragOver={handleDragOver}
              onDrop={() => handleDrop(col.key)}
              className={`bg-white dark:bg-[#1c1917] rounded-xl border-t-4 ${col.color} border border-[#e8e4de] dark:border-[#2a2724] shadow-sm`}
            >
              <div className="px-3 py-2 border-b border-[#e8e4de] dark:border-[#2a2724] flex items-center justify-between">
                <span className="text-xs font-semibold text-[#57534e] dark:text-[#a8a09a]">
                  {col.label}
                </span>
                <span className="text-[10px] bg-[#f8f6f2] dark:bg-[#141210] text-[#8a8075] dark:text-[#87807a] px-1.5 py-0.5 rounded-full">
                  {getColumnTasks(col.key).length}
                </span>
              </div>
              <div className="p-2 space-y-2 min-h-[200px]">
                {getColumnTasks(col.key).map(task => (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={() => handleDragStart(task.id)}
                    className="bg-[#f8f6f2] dark:bg-[#141210] rounded-lg p-3 border border-[#e8e4de] dark:border-[#2a2724] cursor-grab active:cursor-grabbing hover:shadow-sm transition-shadow text-xs space-y-1.5"
                  >
                    <div className="font-medium text-[#1c1917] dark:text-[#f0ece6] text-sm leading-snug line-clamp-2">
                      {task.title}
                    </div>
                    {task.description && (
                      <div className="text-[#8a8075] dark:text-[#87807a] line-clamp-2 text-[11px]">
                        {task.description}
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                      <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${PRIORITY_COLORS[task.priority] || ''}`}>
                        {task.priority}
                      </span>
                      {task.source !== 'manual' && (
                        <span className="text-[10px] text-[#8a8075] dark:text-[#87807a] bg-white dark:bg-[#1c1917] px-1.5 py-0.5 rounded border border-[#e8e4de] dark:border-[#2a2724]">
                          {task.source.replace('ai_', '')}
                        </span>
                      )}
                      {task.status === 'pending_approval' && (
                        <button
                          onClick={() => handleApprove(task.id)}
                          className="text-[10px] font-medium text-[#2b6f4c] dark:text-[#4ade80] hover:underline ml-auto"
                        >
                          Approve
                        </button>
                      )}
                      {!['pending_approval', 'done', 'archived'].includes(task.status) && (
                        <button
                          onClick={() => handleDelete(task.id)}
                          className="text-[10px] text-red-500 hover:underline ml-auto"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {getColumnTasks(col.key).length === 0 && (
                  <div className="text-center py-8 text-[10px] text-[#8a8075] dark:text-[#87807a]">
                    Drop tasks here
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
