import { describe, test, expect, beforeEach, afterEach } from 'bun:test';
import { GatewayEngine, gatewayEngine } from '../api-gateway';
import { steeringController } from '../../steering';

describe('GatewayEngine', () => {
  const agentId = 'test-gw-agent';

  beforeEach(() => {
    steeringController.clear(agentId);
  });

  afterEach(() => {
    steeringController.clear(agentId);
  });

  test('runAgentStream returns a RunHandle with runId and abort', () => {
    const engine = new GatewayEngine();
    const handle = engine.runAgentStream(
      { agentId, task: 'test task' },
      () => {},
    );
    expect(handle.runId).toBeDefined();
    expect(handle.runId.startsWith('run_')).toBe(true);
    expect(typeof handle.abort).toBe('function');
    expect(handle.promise).toBeInstanceOf(Promise);
  });

  test('getTask returns undefined for unknown runId', () => {
    expect(gatewayEngine.getTask('nonexistent')).toBeUndefined();
  });

  test('getTask returns task record after creation', () => {
    const engine = new GatewayEngine();
    const handle = engine.runAgentStream(
      { agentId, task: 'status test' },
      () => {},
    );
    const record = engine.getTask(handle.runId);
    expect(record).toBeDefined();
    expect(record!.runId).toBe(handle.runId);
    expect(record!.agentId).toBe(agentId);
    expect(record!.task).toBe('status test');
    expect(record!.status).toBe('running');
    expect(record!.startedAt).toBeDefined();
  });

  test('cancelTask returns false for unknown runId', () => {
    expect(gatewayEngine.cancelTask('nonexistent')).toBe(false);
  });

  test('cancelTask sets steering signal and updates status', () => {
    const engine = new GatewayEngine();
    const handle = engine.runAgentStream(
      { agentId, task: 'cancel test' },
      () => {},
    );
    expect(steeringController.getSignal(agentId)).toBe('RUN');
    const cancelled = engine.cancelTask(handle.runId);
    expect(cancelled).toBe(true);
    const record = engine.getTask(handle.runId);
    expect(record!.status).toBe('cancelled');
    expect(record!.completedAt).toBeDefined();
    expect(steeringController.getSignal(agentId)).toBe('STOP');
  });

  test('cancelTask returns false if already completed', () => {
    const engine = new GatewayEngine();
    const handle = engine.runAgentStream(
      { agentId, task: 'double cancel' },
      () => {},
    );
    engine.cancelTask(handle.runId);
    const second = engine.cancelTask(handle.runId);
    expect(second).toBe(false);
  });

  test('getStats returns correct counts', () => {
    const engine = new GatewayEngine();
    expect(engine.getStats().totalTasks).toBe(0);
    const h1 = engine.runAgentStream({ agentId, task: 't1' }, () => {});
    expect(engine.getStats().activeTasks).toBe(1);
    expect(engine.getStats().totalTasks).toBe(1);
    const h2 = engine.runAgentStream({ agentId: 'other', task: 't2' }, () => {});
    expect(engine.getStats().activeTasks).toBe(2);
    expect(engine.getStats().totalTasks).toBe(2);
    engine.cancelTask(h1.runId);
    expect(engine.getStats().activeTasks).toBe(1);
    expect(engine.getStats().cancelledTasks).toBe(1);
    engine.cancelTask(h2.runId);
    expect(engine.getStats().activeTasks).toBe(0);
  });

  test('abortSignal triggers abort function', () => {
    const engine = new GatewayEngine();
    const controller = new AbortController();
    const handle = engine.runAgentStream(
      { agentId, task: 'abort signal' },
      () => {},
      controller.signal,
    );
    controller.abort();
    const record = engine.getTask(handle.runId);
    expect(record!.status).toBe('cancelled');
  });
});
