import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { IrreversibleActionGuard } from '../engine';
import { ACTION_TYPES, ACTION_TYPE_DEFINITIONS } from '../types';
import { join } from 'node:path';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';

let TEST_DIR: string;
let engine: IrreversibleActionGuard;
let mockGenerateCalls: any[];

function makeMockLegalGenerate() {
  mockGenerateCalls = [];
  return async (
    _prompt: string,
    _system?: string,
    _model?: string,
    _providerOverride?: string,
    _options?: any,
  ): Promise<{ content: string; model: string; usage: { input: number; output: number } }> => {
    mockGenerateCalls.push({ prompt: _prompt, system: _system });
    return {
      content: JSON.stringify({
        riskLevel: 'high',
        summary: 'This agreement has several high-risk clauses',
        riskyClauses: ['Section 3: Unlimited liability clause', 'Section 7: Auto-renewal with 5x price increase'],
        recommendation: 'Require human lawyer review before signing',
      }),
      model: 'claude-sonnet-5',
      usage: { input: 200, output: 150 },
    };
  };
}

function makeFailingMockGenerate() {
  mockGenerateCalls = [];
  return async () => {
    mockGenerateCalls.push({});
    throw new Error('AI rate limited');
  };
}

beforeEach(async () => {
  TEST_DIR = mkdtempSync(join(tmpdir(), 'ig-test-'));
  await rm(TEST_DIR, { recursive: true, force: true });
  await mkdir(TEST_DIR, { recursive: true });
});

afterEach(async () => {
  if (engine) await engine.shutdown();
  await rm(TEST_DIR, { recursive: true, force: true });
});

describe('IrreversibleActionGuard', () => {
  describe('submitAction()', () => {
    for (const actionType of ACTION_TYPES) {
      it(`submits ${actionType} with correct guard steps`, async () => {
        engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
        await engine.init();
        const def = ACTION_TYPE_DEFINITIONS[actionType];
        const action = await engine.submitAction({ actionType, params: {} });
        expect(action.id).toBeTruthy();
        expect(action.actionType).toBe(actionType);
        expect(action.steps).toHaveLength(def.steps.length);
        expect(action.steps.every(s => s.completedAt === null)).toBe(true);
        if (def.coolingPeriodMs > 0) {
          expect(action.status).toBe('cooling');
          expect(action.coolingPeriodEnd).not.toBeNull();
        } else {
          expect(action.status).toBe('awaitingConfirmations');
        }
      });
    }

    it('submits massEmail with typeConfirm step', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const action = await engine.submitAction({ actionType: 'massEmail', params: { recipients: 15000 } });
      expect(action.steps[0].type).toBe('typeConfirm');
      expect(action.steps[0].label).toContain('CONFIRM');
    });

    it('submits spendOver1K with cooling period', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const action = await engine.submitAction({ actionType: 'spendOver1K', params: { amount: 2500 } });
      expect(action.status).toBe('cooling');
      expect(new Date(action.coolingPeriodEnd!).getTime()).toBeGreaterThan(Date.now());
    });

    it('submits deleteCustomerData with 4 steps', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const action = await engine.submitAction({ actionType: 'deleteCustomerData', params: { customerId: '123' } });
      expect(action.steps).toHaveLength(4);
      const typeConfirmSteps = action.steps.filter(s => s.type === 'typeConfirm');
      expect(typeConfirmSteps).toHaveLength(3);
      const backupSteps = action.steps.filter(s => s.type === 'backupVerify');
      expect(backupSteps).toHaveLength(1);
    });
  });

  describe('confirm()', () => {
    it('completes full approval flow for massEmail', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const action = await engine.submitAction({ actionType: 'massEmail', params: { recipients: 15000 } });
      expect(action.status).toBe('awaitingConfirmations');

      const confirmed = await engine.confirm(action.id, 'typeConfirm', 'CONFIRM');
      expect(confirmed.status).toBe('approved');
      expect(confirmed.steps[0].completedAt).not.toBeNull();
      expect(confirmed.steps[0].value).toBe('CONFIRM');
    });

    it('completes full approval flow for deployProduction', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const action = await engine.submitAction({ actionType: 'deployProduction', params: { version: '2.1.0' } });
      expect(action.status).toBe('awaitingConfirmations');

      const s1 = await engine.confirm(action.id, 'desktopConfirm', 'CONFIRM', 'founder');
      expect(s1.status).toBe('awaitingConfirmations');

      const s2 = await engine.confirm(action.id, 'mobileApprove', 'CONFIRM', 'founder');
      expect(s2.status).toBe('approved');
    });

    it('completes full approval flow for deleteCustomerData', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const action = await engine.submitAction({ actionType: 'deleteCustomerData', params: { customerId: '123' } });
      expect(action.status).toBe('awaitingConfirmations');

      await engine.confirm(action.id, 'typeConfirm', 'CONFIRM');
      await engine.confirm(action.id, 'typeConfirm', 'CONFIRM');
      await engine.confirm(action.id, 'typeConfirm', 'CONFIRM');
      const final = await engine.confirm(action.id, 'backupVerify', 'verified', 'founder');
      expect(final.status).toBe('approved');
    });

    it('rejects on failed type confirmation', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const action = await engine.submitAction({ actionType: 'massEmail', params: { recipients: 15000 } });
      const rejected = await engine.confirm(action.id, 'typeConfirm', 'CANCEL');
      expect(rejected.status).toBe('rejected');
      expect(rejected.error).toContain('failed');
    });

    it('confirms fireAgent with reason + typeConfirm', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const action = await engine.submitAction({ actionType: 'fireAgent', params: { agentId: 'agent-42' } });
      expect(action.status).toBe('awaitingConfirmations');

      const s1 = await engine.confirm(action.id, 'reasonRecord', 'Agent performance below threshold for 30 days');
      expect(s1.status).toBe('awaitingConfirmations');

      const s2 = await engine.confirm(action.id, 'typeConfirm', 'CONFIRM');
      expect(s2.status).toBe('approved');
      expect(s2.steps[0].value).toBe('Agent performance below threshold for 30 days');
    });

    it('throws for non-existent action', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      expect(engine.confirm('nonexistent-id', 'typeConfirm', 'CONFIRM')).rejects.toThrow('not found');
    });

    it('throws for wrong confirmation type', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const action = await engine.submitAction({ actionType: 'massEmail', params: {} });
      expect(engine.confirm(action.id, 'mobileApprove', 'CONFIRM')).rejects.toThrow('No pending step');
    });

    it('throws for already approved action', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const action = await engine.submitAction({ actionType: 'massEmail', params: {} });
      await engine.confirm(action.id, 'typeConfirm', 'CONFIRM');
      expect(engine.confirm(action.id, 'typeConfirm', 'CONFIRM')).rejects.toThrow('Cannot confirm in status');
    });
  });

  describe('cooling period', () => {
    it('prevents confirmations during cooling period', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const action = await engine.submitAction({ actionType: 'spendOver1K', params: { amount: 2500 } });
      expect(action.status).toBe('cooling');
      expect(engine.confirm(action.id, 'cooldownWait', 'CONFIRM')).rejects.toThrow('cooling period');
    });

    it('expires cooling when time has passed', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const action = await engine.submitAction({ actionType: 'spendOver1K', params: { amount: 2500 } });
      action.coolingPeriodEnd = new Date(Date.now() - 1000).toISOString();
      const refreshed = await engine.getAction(action.id);
      expect(refreshed!.status).toBe('expired');
    });

    it('allows confirmation after cooling expires', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const action = await engine.submitAction({ actionType: 'spendOver1K', params: { amount: 2500 } });
      action.coolingPeriodEnd = new Date(Date.now() - 1000).toISOString();
      const confirmed = await engine.confirm(action.id, 'cooldownWait', 'CONFIRM');
      expect(confirmed.status).toBe('approved');
    });
  });

  describe('AI legal review', () => {
    it('performs AI review on legalAgreement submission', async () => {
      engine = new IrreversibleActionGuard(
        { dataDir: TEST_DIR },
        { generate: makeMockLegalGenerate() },
      );
      await engine.init();
      const action = await engine.submitAction({
        actionType: 'legalAgreement',
        params: { contractText: 'This is a binding legal agreement with unlimited liability...' },
      });
      expect(mockGenerateCalls).toHaveLength(1);
      expect(action.aiAnalysis).toBeTruthy();
      const analysis = JSON.parse(action.aiAnalysis!);
      expect(analysis.riskLevel).toBe('high');
      expect(analysis.riskyClauses).toHaveLength(2);
    });

    it('handles AI failure gracefully for legal review', async () => {
      engine = new IrreversibleActionGuard(
        { dataDir: TEST_DIR },
        { generate: makeFailingMockGenerate() },
      );
      await engine.init();
      const action = await engine.submitAction({
        actionType: 'legalAgreement',
        params: { contractText: 'Some legal text...' },
      });
      expect(action.aiAnalysis).toBeTruthy();
      const analysis = JSON.parse(action.aiAnalysis!);
      expect(analysis.recommendation).toContain('human lawyer');
    });

    it('does not call AI for non-legal action types', async () => {
      engine = new IrreversibleActionGuard(
        { dataDir: TEST_DIR },
        { generate: makeMockLegalGenerate() },
      );
      await engine.init();
      await engine.submitAction({ actionType: 'massEmail', params: { recipients: 1000 } });
      expect(mockGenerateCalls).toHaveLength(0);
    });
  });

  describe('getAction() and listActions()', () => {
    it('returns null for non-existent action', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const result = await engine.getAction('nonexistent');
      expect(result).toBeNull();
    });

    it('lists actions sorted by newest first', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const a1 = await engine.submitAction({ actionType: 'massEmail', params: {} });
      await new Promise(r => setTimeout(r, 5));
      const a2 = await engine.submitAction({ actionType: 'deployProduction', params: {} });
      const { actions, total } = await engine.listActions();
      expect(total).toBe(2);
      expect(actions[0].id).toBe(a2.id);
      expect(actions[1].id).toBe(a1.id);
    });

    it('filters by status', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      await engine.submitAction({ actionType: 'massEmail', params: {} });
      await engine.submitAction({ actionType: 'fireAgent', params: {} });
      const { actions } = await engine.listActions({ status: 'awaitingConfirmations' });
      expect(actions.length).toBe(2);
    });

    it('filters by actionType', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      await engine.submitAction({ actionType: 'massEmail', params: {} });
      await engine.submitAction({ actionType: 'deployProduction', params: {} });
      const { actions } = await engine.listActions({ actionType: 'massEmail' });
      expect(actions).toHaveLength(1);
      expect(actions[0].actionType).toBe('massEmail');
    });

    it('respects pagination', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      for (let i = 0; i < 10; i++) {
        await engine.submitAction({ actionType: 'massEmail', params: { idx: i } });
      }
      const { actions, total } = await engine.listActions({ limit: 3, offset: 0 });
      expect(actions).toHaveLength(3);
      expect(total).toBe(10);
    });
  });

  describe('getStats()', () => {
    it('returns zero stats for empty engine', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const stats = await engine.getStats();
      expect(stats.total).toBe(0);
      expect(stats.byStatus).toEqual({});
      expect(stats.byType).toEqual({});
    });

    it('returns accurate stats after actions', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      await engine.submitAction({ actionType: 'massEmail', params: {} });
      await engine.submitAction({ actionType: 'deployProduction', params: {} });
      const stats = await engine.getStats();
      expect(stats.total).toBe(2);
      expect(stats.byType.massEmail).toBe(1);
      expect(stats.byType.deployProduction).toBe(1);
      expect(stats.byRisk.high).toBe(1);
      expect(stats.byRisk.critical).toBe(1);
    });
  });

  describe('persistence', () => {
    it('persists and reloads actions across init/shutdown/init', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const a1 = await engine.submitAction({ actionType: 'massEmail', params: { recipients: 10000 } });
      const a2 = await engine.submitAction({ actionType: 'deployProduction', params: { version: '1.0' } });
      await engine.flush();
      await engine.shutdown();

      const engine2 = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine2.init();
      const d1 = await engine2.getAction(a1.id);
      const d2 = await engine2.getAction(a2.id);
      expect(d1).not.toBeNull();
      expect(d1!.actionType).toBe('massEmail');
      expect(d2).not.toBeNull();
      expect(d2!.actionType).toBe('deployProduction');
      const { total } = await engine2.listActions();
      expect(total).toBe(2);
      await engine2.shutdown();
    });

    it('handles corrupt JSONL lines gracefully', async () => {
      await writeFile(join(TEST_DIR, 'actions.jsonl'), 'not json\n{"id": "bad"}\n', 'utf-8');
      const engine2 = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine2.init();
      const { total } = await engine2.listActions();
      expect(total).toBe(0);
      await engine2.shutdown();
    });
  });

  describe('concurrency and edge cases', () => {
    it('handles concurrent submissions', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const promises = Array.from({ length: 5 }, (_, i) =>
        engine.submitAction({ actionType: 'massEmail', params: { idx: i } }),
      );
      const results = await Promise.all(promises);
      expect(results).toHaveLength(5);
      expect(results.every(r => r.id)).toBe(true);
      const { total } = await engine.listActions();
      expect(total).toBe(5);
    });

    it('generates unique IDs', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const a1 = await engine.submitAction({ actionType: 'massEmail', params: {} });
      const a2 = await engine.submitAction({ actionType: 'deployProduction', params: {} });
      expect(a1.id).not.toBe(a2.id);
    });

    it('deleteAction removes action', async () => {
      engine = new IrreversibleActionGuard({ dataDir: TEST_DIR });
      await engine.init();
      const action = await engine.submitAction({ actionType: 'massEmail', params: {} });
      expect(await engine.getAction(action.id)).not.toBeNull();
      expect(await engine.deleteAction(action.id)).toBe(true);
      expect(await engine.getAction(action.id)).toBeNull();
      expect(await engine.deleteAction('nonexistent')).toBe(false);
    });
  });

  describe('config', () => {
    it('uses default config values', () => {
      const e = new IrreversibleActionGuard();
      expect(e).toBeTruthy();
    });

    it('accepts custom config', () => {
      const e = new IrreversibleActionGuard({ maxActions: 5000 });
      expect(e).toBeTruthy();
    });
  });
});
