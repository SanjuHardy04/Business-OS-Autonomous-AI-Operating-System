import * as React from 'react';
import type { HealthScoreResult } from '../../server/agents/advanced/health-score';
import type { HealthStats, HealthAlert } from '../../server/agents/advanced/health-score';
import type { QueueStats } from '../../server/agents/queue';
import type { AgentMetrics } from '../../server/agents/advanced/analytics';

export interface HealthSSESnapshot {
  scores: HealthScoreResult[];
  stats: HealthStats;
  queueStats: QueueStats;
  metrics: AgentMetrics[];
  alerts: HealthAlert[];
  timestamp: string;
}

type ConnectionState = 'connecting' | 'connected' | 'disconnected' | 'error';

export function useAgentHealthSSE() {
  const [snapshot, setSnapshot] = React.useState<HealthSSESnapshot | null>(null);
  const [connectionState, setConnectionState] = React.useState<ConnectionState>('disconnected');
  const [lastError, setLastError] = React.useState<string | null>(null);
  const eventSourceRef = React.useRef<EventSource | null>(null);

  React.useEffect(() => {
    const es = new EventSource('/api/agent-health/stream');
    eventSourceRef.current = es;
    setConnectionState('connecting');

    es.addEventListener('connected', () => {
      setConnectionState('connected');
      setLastError(null);
    });

    es.addEventListener('health-snapshot', (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data) as HealthSSESnapshot;
        setSnapshot(data);
        setConnectionState('connected');
        setLastError(null);
      } catch {
        setLastError('Failed to parse health data');
      }
    });

    es.addEventListener('error', (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        setLastError(data.message || 'SSE error');
      } catch {
        setLastError('SSE connection error');
      }
      setConnectionState('error');
    });

    es.onerror = () => {
      setConnectionState('disconnected');
      setLastError('Connection lost — retrying...');
    };

    es.onopen = () => {
      setConnectionState('connected');
      setLastError(null);
    };

    return () => {
      es.close();
      eventSourceRef.current = null;
      setConnectionState('disconnected');
    };
  }, []);

  return { snapshot, connectionState, error: lastError };
}
