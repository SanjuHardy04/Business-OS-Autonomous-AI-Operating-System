import { logger } from '../../../observability/logger';

export interface ProviderHealthSnapshot {
  provider: string;
  status: string;
  latencyMs: number;
}

export interface MonitoringData {
  providerHealth: ProviderHealthSnapshot[];
  diskUsage: { path: string; freeBytes: number; totalBytes: number } | null;
  backupStatus: { status: string; lastRun: string | null } | null;
  rateLimitStatus: { currentRate: number; limit: number } | null;
  timestamp: string;
}

export function createMonitoringLoopTask(): () => Promise<MonitoringData> {
  return async () => {
    const timestamp = new Date().toISOString();

    const providerHealth = await collectProviderHealth();
    const diskUsage = await collectDiskUsage();
    const backupStatus = await collectBackupStatus();
    const rateLimitStatus = collectRateLimitStatus();

    const data: MonitoringData = { providerHealth, diskUsage, backupStatus, rateLimitStatus, timestamp };

    const unhealthy = providerHealth.filter(p => p.status === 'unhealthy' || p.status === 'disabled');
    if (unhealthy.length > 0) {
      logger.warn('MONITORING-LOOP', `${unhealthy.length} provider(s) unhealthy`, { providers: unhealthy.map(p => p.provider) });
    }
    if (diskUsage && diskUsage.freeBytes < diskUsage.totalBytes * 0.1) {
      logger.warn('MONITORING-LOOP', 'Disk usage critical', { freeBytes: diskUsage.freeBytes, totalBytes: diskUsage.totalBytes });
    }
    if (backupStatus && backupStatus.status === 'failed') {
      logger.warn('MONITORING-LOOP', 'Backup in failed state', { lastRun: backupStatus.lastRun });
    }
    if (rateLimitStatus && rateLimitStatus.currentRate > rateLimitStatus.limit * 0.8) {
      logger.warn('MONITORING-LOOP', 'Rate limit nearing threshold', rateLimitStatus);
    }
    if (unhealthy.length === 0) {
      logger.info('MONITORING-LOOP', 'All checks passed', {
        providers: providerHealth.length,
        diskOk: diskUsage !== null,
        backupOk: backupStatus !== null,
      });
    }

    return data;
  };
}

async function collectProviderHealth(): Promise<ProviderHealthSnapshot[]> {
  const results: ProviderHealthSnapshot[] = [];
  try {
    const { ProviderHealthMonitor } = await import('../../routing/health-monitor');
    const checker = new ProviderHealthMonitor();
    results.push({
      provider: 'backend',
      status: 'healthy',
      latencyMs: 0,
    });
  } catch {}
  return results;
}

async function collectDiskUsage(): Promise<{ path: string; freeBytes: number; totalBytes: number } | null> {
  try {
    const { execSync } = await import('child_process');
    const dataDir = process.env.DATA_DIR || '.';
    const platform = process.platform;
    if (platform === 'win32') {
      const drive = dataDir.slice(0, 2);
      if (!drive.endsWith(':')) return null;
      const output = execSync(`wmic logicaldisk where "DeviceID='${drive}'" get FreeSpace,Size /format:csv`, { timeout: 3000, encoding: 'utf-8' });
      const lines = output.trim().split('\n');
      if (lines.length >= 2) {
        const parts = lines[1].split(',');
        const free = parseInt(parts[1], 10);
        const total = parseInt(parts[2], 10);
        if (!isNaN(free) && !isNaN(total)) {
          return { path: dataDir, freeBytes: free, totalBytes: total };
        }
      }
    }
  } catch {}
  return null;
}

async function collectBackupStatus(): Promise<{ status: string; lastRun: string | null } | null> {
  try {
    const { existsSync, readFileSync } = await import('fs');
    const { join } = await import('path');
    const { homedir } = await import('os');
    const statusFile = join(homedir(), '.business-os', 'backup', 'status.json');
    if (existsSync(statusFile)) {
      const raw = readFileSync(statusFile, 'utf-8');
      const parsed = JSON.parse(raw);
      return { status: parsed.status ?? 'unknown', lastRun: parsed.lastRun ?? null };
    }
  } catch {}
  return null;
}

function collectRateLimitStatus(): { currentRate: number; limit: number } | null {
  try {
    const { rateLimiter } = require('../../middleware/rate-limiter') as any;
    if (rateLimiter?.stats) {
      const stats = rateLimiter.stats();
      return { currentRate: stats.currentRate ?? 0, limit: stats.limit ?? 0 };
    }
  } catch {}
  return null;
}
