import * as React from 'react';
import { api } from '../../api/client';
import type { DashboardSummary } from '../../../server/dashboard/types';

interface UseDashboardResult {
  data: DashboardSummary | null;
  loading: boolean;
  lastUpdated: Date | null;
  error: string | null;
  stale: boolean;
  refresh: () => void;
}

export function useDashboard(refreshIntervalMs = 30_000): UseDashboardResult {
  const [data, setData] = React.useState<DashboardSummary | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [lastUpdated, setLastUpdated] = React.useState<Date | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [stale, setStale] = React.useState(false);

  const fetch = React.useCallback(async () => {
    try {
      const result = await api.dashboard.getSummary();
      setData(result);
      setLastUpdated(new Date());
      setError(null);
      setStale(result.stale ?? false);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to fetch dashboard data';
      setError(msg);
      setStale(true);
      if (!data) {
        setLoading(true);
      }
    } finally {
      setLoading(false);
    }
  }, [data]);

  const refresh = React.useCallback(() => {
    setLoading(true);
    setError(null);
    fetch();
  }, [fetch]);

  React.useEffect(() => {
    fetch();
    const interval = setInterval(fetch, refreshIntervalMs);
    return () => clearInterval(interval);
  }, [fetch, refreshIntervalMs]);

  React.useEffect(() => {
    const handleVisibility = () => {
      if (!document.hidden) {
        fetch();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [fetch]);

  React.useEffect(() => {
    const handleOnline = () => {
      if (navigator.onLine) {
        fetch();
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [fetch]);

  return { data, loading, lastUpdated, error, stale, refresh };
}
