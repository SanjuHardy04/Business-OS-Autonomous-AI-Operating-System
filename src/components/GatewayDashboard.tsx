import * as React from 'react';
import { api } from '../api/client';

export default function GatewayDashboard() {
  const [stats, setStats] = React.useState<Awaited<ReturnType<typeof api.gateway.stats>> | null>(null);
  const [runId, setRunId] = React.useState('');
  const [taskInfo, setTaskInfo] = React.useState<Awaited<ReturnType<typeof api.gateway.status>> | null>(null);

  React.useEffect(() => {
    api.gateway.stats().then(setStats).catch(() => {});
  }, []);

  const lookupTask = async () => {
    if (!runId) return;
    try {
      const info = await api.gateway.status(runId);
      setTaskInfo(info);
    } catch {
      setTaskInfo(null);
    }
  };

  return (
    <div style={{ padding: '24px', maxWidth: '800px' }}>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '16px' }}>API Gateway</h1>
      <p style={{ marginBottom: '24px', color: '#666' }}>
        REST API + WebSocket gateway for external tools to interact with agents.
        Stream agent execution via SSE at <code>POST /api/gateway/run</code>,
        or connect via WebSocket at <code>WS /api/gateway/ws/:agentId</code>.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '12px', marginBottom: '24px' }}>
        {(['totalTasks', 'activeTasks', 'completedTasks', 'failedTasks', 'cancelledTasks'] as const).map((key) => (
          <div key={key} style={{ background: '#f5f5f5', borderRadius: '8px', padding: '12px', textAlign: 'center' }}>
            <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{stats?.[key] ?? '-'}</div>
            <div style={{ fontSize: '0.75rem', color: '#666', marginTop: '4px', textTransform: 'capitalize' }}>
              {key.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase())}
            </div>
          </div>
        ))}
      </div>

      <div style={{ background: '#f5f5f5', borderRadius: '8px', padding: '16px', marginBottom: '16px' }}>
        <h3 style={{ fontWeight: 600, marginBottom: '8px' }}>Lookup Task</h3>
        <div style={{ display: 'flex', gap: '8px' }}>
          <input
            value={runId}
            onChange={(e) => setRunId(e.target.value)}
            placeholder="Enter run ID..."
            style={{ flex: 1, padding: '8px', border: '1px solid #ddd', borderRadius: '4px' }}
          />
          <button onClick={lookupTask} style={{ padding: '8px 16px', background: '#0070f3', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
            Lookup
          </button>
        </div>
        {taskInfo && (
          <div style={{ marginTop: '12px', fontSize: '0.875rem' }}>
            <div><strong>Run ID:</strong> {taskInfo.runId}</div>
            <div><strong>Status:</strong> {taskInfo.status}</div>
            <div><strong>Agent:</strong> {taskInfo.agentId}</div>
            <div><strong>Task:</strong> {taskInfo.task}</div>
            <div><strong>Started:</strong> {new Date(taskInfo.startedAt).toLocaleString()}</div>
            {taskInfo.completedAt && <div><strong>Completed:</strong> {new Date(taskInfo.completedAt).toLocaleString()}</div>}
            {taskInfo.error && <div><strong>Error:</strong> {taskInfo.error}</div>}
          </div>
        )}
      </div>
    </div>
  );
}
