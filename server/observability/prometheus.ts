import http from 'http';
import { observabilityConfig } from './config';
import { getAgentMetrics } from './agent-metrics';
import { getPrometheusMetrics as getSubsystemMetrics } from './metrics';
import { logger } from './logger';

let server: http.Server | null = null;
let startAttempted = false;

export interface PrometheusServerStatus {
  running: boolean;
  port: number;
  error?: string;
}

export function getPrometheusStatus(): PrometheusServerStatus {
  if (!observabilityConfig.METRICS_PROMETHEUS) {
    return { running: false, port: observabilityConfig.METRICS_PROMETHEUS_PORT, error: 'disabled by config' };
  }
  if (!server) {
    return { running: false, port: observabilityConfig.METRICS_PROMETHEUS_PORT, error: startAttempted ? 'failed to start' : 'not started' };
  }
  return { running: server.listening, port: (server.address() as any)?.port || observabilityConfig.METRICS_PROMETHEUS_PORT };
}

export async function getCombinedMetrics(): Promise<string> {
  const parts: string[] = [];

  try {
    const agentMetrics = await getAgentMetrics();
    if (agentMetrics) parts.push(agentMetrics);
  } catch (e: any) {
    logger.warn('prometheus', 'Failed to collect agent metrics', { error: e.message });
  }

  try {
    const subsystemMetrics = getSubsystemMetrics();
    if (subsystemMetrics) parts.push(subsystemMetrics);
  } catch (e: any) {
    logger.warn('prometheus', 'Failed to collect subsystem metrics', { error: e.message });
  }

  return parts.join('\n');
}

async function handleMetricsRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.writeHead(405, { 'Content-Type': 'text/plain' });
    res.end('Method Not Allowed');
    return;
  }

  if (req.url !== '/metrics' && req.url !== '/metrics/') {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not Found');
    return;
  }

  try {
    const metrics = await getCombinedMetrics();
    res.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Length': Buffer.byteLength(metrics).toString(),
    });
    res.end(metrics);
  } catch (e: any) {
    logger.error('prometheus', 'Metrics generation failed', { error: e.message });
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end(`# ERROR: ${e.message}\n`);
  }
}

export async function startPrometheusServer(): Promise<void> {
  if (server) return;
  if (!observabilityConfig.METRICS_PROMETHEUS) return;

  startAttempted = true;
  const port = observabilityConfig.METRICS_PROMETHEUS_PORT;

  return new Promise((resolve, reject) => {
    server = http.createServer(handleMetricsRequest);

    server.on('error', (err: NodeJS.ErrnoException) => {
      logger.error('prometheus', 'Prometheus HTTP server error', { error: err.message, code: err.code });
      if (err.code === 'EADDRINUSE') {
        logger.error('prometheus', `Port ${port} already in use — metrics endpoint unavailable`);
        server = null;
        resolve();
        return;
      }
      server = null;
      reject(err);
    });

    server.listen(port, '127.0.0.1', () => {
      logger.info('prometheus', `Prometheus metrics endpoint started`, { port });
      resolve();
    });
  });
}

export async function stopPrometheusServer(): Promise<void> {
  if (!server) return;
  return new Promise((resolve) => {
    server!.close(() => {
      logger.info('prometheus', 'Prometheus metrics endpoint stopped');
      server = null;
      startAttempted = false;
      resolve();
    });
  });
}

export function resetPrometheus(): void {
  server = null;
  startAttempted = false;
}
