import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { startPrometheusServer, stopPrometheusServer, getCombinedMetrics, getPrometheusStatus, resetPrometheus } from '../prometheus';
import { resetAgentMetrics } from '../agent-metrics';
import { resetMetrics } from '../metrics';

beforeEach(() => {
  resetPrometheus();
  resetAgentMetrics();
  resetMetrics();
});

afterEach(async () => {
  await stopPrometheusServer();
  resetPrometheus();
  resetAgentMetrics();
  resetMetrics();
});

describe('getCombinedMetrics', () => {
  it('returns agent metric headers even when no runs tracked', async () => {
    const metrics = await getCombinedMetrics();
    expect(metrics).toContain('agent_runs_total');
    expect(metrics).toContain('# HELP');
  });

  it('returns agent metrics when agent-metrics exist', async () => {
    const { trackAgentRun } = await import('../agent-metrics');
    trackAgentRun('agent-1', { agentId: 'agent-1', agentName: 'TestAgent', department: 'eng' });

    const metrics = await getCombinedMetrics();
    expect(metrics).toContain('agent_runs_total');
    expect(metrics).toContain('agent-1');
    expect(metrics).toContain('TestAgent');
  });

  it('returns subsystem metrics when they exist', async () => {
    const { trackRequest } = await import('../metrics');
    trackRequest('test_subsystem', 42, false);

    const metrics = await getCombinedMetrics();
    expect(metrics).toContain('test_subsystem_requests_last_minute');
  });

  it('combines both agent and subsystem metrics', async () => {
    const { trackAgentRun } = await import('../agent-metrics');
    const { trackRequest } = await import('../metrics');
    trackAgentRun('agent-2', { agentId: 'agent-2', agentName: 'AgentTwo', department: 'product' });
    trackRequest('api', 100, false);

    const metrics = await getCombinedMetrics();
    expect(metrics).toContain('agent_runs_total');
    expect(metrics).toContain('api_requests_last_minute');
  });

  it('includes subsystem metric headers', async () => {
    const metrics = await getCombinedMetrics();
    expect(metrics).toContain('# HELP');
    expect(metrics).toContain('# TYPE');
  });
});

describe('getPrometheusStatus', () => {
  it('returns not-started status initially', () => {
    const status = getPrometheusStatus();
    expect(status.running).toBe(false);
    expect(status.port).toBe(9464);
    expect(status.error).toBe('disabled by config');
  });
});

describe('startPrometheusServer', () => {
  it('starts and stops server successfully on a random port', async () => {
    const port = 9465;
    const origPort = process.env.METRICS_PROMETHEUS_PORT;
    process.env.METRICS_PROMETHEUS_PORT = String(port);
    process.env.METRICS_PROMETHEUS = 'true';

    const { observabilityConfig } = await import('../config');
    const origEnabled = observabilityConfig.METRICS_PROMETHEUS;
    (observabilityConfig as any).METRICS_PROMETHEUS = true;
    (observabilityConfig as any).METRICS_PROMETHEUS_PORT = port;

    try {
      await startPrometheusServer();
      const status = getPrometheusStatus();
      expect(status.running).toBe(true);
      expect(status.error).toBeUndefined();

      const http = await import('http');
      const metrics = await new Promise<string>((resolve, reject) => {
        http.default.get(`http://127.0.0.1:${port}/metrics`, (res) => {
          let data = '';
          res.on('data', (chunk) => { data += chunk; });
          res.on('end', () => resolve(data));
        }).on('error', reject);
      });
      expect(typeof metrics).toBe('string');
    } finally {
      await stopPrometheusServer();
      (observabilityConfig as any).METRICS_PROMETHEUS = origEnabled;
      if (origPort) process.env.METRICS_PROMETHEUS_PORT = origPort;
      else delete process.env.METRICS_PROMETHEUS_PORT;
    }
  }, 10000);

  it('returns 404 for non-metrics paths', async () => {
    const port = 9466;
    process.env.METRICS_PROMETHEUS_PORT = String(port);
    process.env.METRICS_PROMETHEUS = 'true';

    const { observabilityConfig } = await import('../config');
    const origEnabled = observabilityConfig.METRICS_PROMETHEUS;
    (observabilityConfig as any).METRICS_PROMETHEUS = true;
    (observabilityConfig as any).METRICS_PROMETHEUS_PORT = port;

    try {
      await startPrometheusServer();
      const http = await import('http');
      const { statusCode, body } = await new Promise<{ statusCode: number; body: string }>((resolve, reject) => {
        http.default.get(`http://127.0.0.1:${port}/health`, (res) => {
          let data = '';
          res.on('data', (chunk) => { data += chunk; });
          res.on('end', () => resolve({ statusCode: res.statusCode!, body: data }));
        }).on('error', reject);
      });
      expect(statusCode).toBe(404);
      expect(body).toBe('Not Found');
    } finally {
      await stopPrometheusServer();
      (observabilityConfig as any).METRICS_PROMETHEUS = origEnabled;
      delete process.env.METRICS_PROMETHEUS_PORT;
    }
  }, 10000);

  it('returns 405 for non-GET methods', async () => {
    const port = 9467;
    process.env.METRICS_PROMETHEUS = 'true';
    const { observabilityConfig } = await import('../config');
    const origEnabled = observabilityConfig.METRICS_PROMETHEUS;
    (observabilityConfig as any).METRICS_PROMETHEUS = true;
    (observabilityConfig as any).METRICS_PROMETHEUS_PORT = port;

    try {
      await startPrometheusServer();
      const http = await import('http');
      const { statusCode } = await new Promise<{ statusCode: number }>((resolve, reject) => {
        const req = http.default.request(`http://127.0.0.1:${port}/metrics`, { method: 'POST' }, (res) => {
          let data = '';
          res.on('data', () => {});
          res.on('end', () => resolve({ statusCode: res.statusCode! }));
        });
        req.on('error', reject);
        req.end();
      });
      expect(statusCode).toBe(405);
    } finally {
      await stopPrometheusServer();
      (observabilityConfig as any).METRICS_PROMETHEUS = origEnabled;
      delete process.env.METRICS_PROMETHEUS_PORT;
    }
  }, 10000);

  it('handles port already in use without throwing', async () => {
    const port = 9468;
    const { observabilityConfig } = await import('../config');
    const origPort = observabilityConfig.METRICS_PROMETHEUS_PORT;
    const origEnabled = observabilityConfig.METRICS_PROMETHEUS;
    (observabilityConfig as any).METRICS_PROMETHEUS = true;
    (observabilityConfig as any).METRICS_PROMETHEUS_PORT = port;

    try {
      const http = await import('http');
      const occupyingServer = http.default.createServer(() => {});
      await new Promise<void>((resolve) => occupyingServer.listen(port, '127.0.0.1', resolve));

      await startPrometheusServer();
      expect(getPrometheusStatus().running).toBe(false);
      expect(getPrometheusStatus().error).toContain('failed');

      await new Promise<void>((resolve) => occupyingServer.close(() => resolve()));
    } finally {
      await stopPrometheusServer();
      (observabilityConfig as any).METRICS_PROMETHEUS = origEnabled;
      (observabilityConfig as any).METRICS_PROMETHEUS_PORT = origPort;
    }
  }, 10000);

  it('does not start when METRICS_PROMETHEUS is disabled', async () => {
    const { observabilityConfig } = await import('../config');
    const origEnabled = observabilityConfig.METRICS_PROMETHEUS;
    (observabilityConfig as any).METRICS_PROMETHEUS = false;

    try {
      await startPrometheusServer();
      expect(getPrometheusStatus().running).toBe(false);
    } finally {
      (observabilityConfig as any).METRICS_PROMETHEUS = origEnabled;
    }
  });

  it('is idempotent — calling start twice does not error', async () => {
    const port = 9469;
    const { observabilityConfig } = await import('../config');
    const origPort = observabilityConfig.METRICS_PROMETHEUS_PORT;
    const origEnabled = observabilityConfig.METRICS_PROMETHEUS;
    (observabilityConfig as any).METRICS_PROMETHEUS = true;
    (observabilityConfig as any).METRICS_PROMETHEUS_PORT = port;

    try {
      await startPrometheusServer();
      await startPrometheusServer();
      const status = getPrometheusStatus();
      expect(status.running).toBe(true);
    } finally {
      await stopPrometheusServer();
      (observabilityConfig as any).METRICS_PROMETHEUS = origEnabled;
      (observabilityConfig as any).METRICS_PROMETHEUS_PORT = origPort;
    }
  }, 10000);

  it('stop is idempotent — calling stop twice does not error', async () => {
    await stopPrometheusServer();
    await stopPrometheusServer();
    expect(getPrometheusStatus().running).toBe(false);
  });
});
