import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  type ActionType, type GuardStatus, type ConfirmationType,
  type GuardAction, type GuardStep, type IrreversibleGuardConfig,
  type ActionFilter, type SubmitActionRequest,
  GuardActionSchema, DEFAULT_CONFIG,
  ACTION_TYPE_DEFINITIONS, GUARD_STATUS_TRANSITIONS,
  generateGuardId, isCoolingExpired, canTransition,
} from './types';
import { generate as defaultGenerate } from '../ai/router';

const HOME_DIR = process.env.HOME || process.env.USERPROFILE || '~';
const DEFAULT_DATA_DIR = join(HOME_DIR, '.business-os', 'irreversible-guard');

type GenerateFn = typeof defaultGenerate;

const LEGAL_REVIEW_SYSTEM_PROMPT = `You are a legal risk analyst. Given a legal agreement text, analyze it and return structured JSON with:
1. "riskLevel": "low" | "medium" | "high" | "critical"
2. "summary": "One-paragraph summary of key points"
3. "riskyClauses": ["List of specific clauses that need human lawyer review"]
4. "recommendation": "Whether to proceed, get lawyer review, or reject"

Respond ONLY with valid JSON. No preamble, no markdown, no code fences.`;

const LEGAL_REVIEW_RETRY_PROMPT = `You MUST respond with ONLY valid JSON. Use this exact schema:
{
  "riskLevel": "low | medium | high | critical",
  "summary": "string",
  "riskyClauses": ["string", ...],
  "recommendation": "string"
}

JSON only:`;

export class IrreversibleActionGuard {
  private actions: Map<string, GuardAction> = new Map();
  private config: IrreversibleGuardConfig;
  private dataDir: string;
  private dirty = false;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private initPromise: Promise<void> | null = null;
  private mutex = new Map<string, Promise<void>>();
  private generate: GenerateFn;

  constructor(config?: Partial<IrreversibleGuardConfig>, deps?: { generate?: GenerateFn }) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.dataDir = this.config.dataDir ?? DEFAULT_DATA_DIR;
    this.generate = deps?.generate ?? defaultGenerate;
  }

  async init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      await mkdir(this.dataDir, { recursive: true });
      await this.load();
      this.flushTimer = setInterval(() => this.flush(), this.config.flushIntervalMs);
    })();
    return this.initPromise;
  }

  async shutdown(): Promise<void> {
    if (this.flushTimer) clearInterval(this.flushTimer);
    await this.flush();
    this.actions.clear();
    this.initPromise = null;
  }

  async submitAction(request: SubmitActionRequest): Promise<GuardAction> {
    await this.ensureInit();
    const def = ACTION_TYPE_DEFINITIONS[request.actionType];
    const now = new Date().toISOString();
    const id = generateGuardId();

    const steps: GuardStep[] = def.steps.map((t, i) => ({
      type: t,
      label: this.getStepLabel(t, i),
      required: true,
      completedAt: null,
      completedBy: null,
      value: null,
    }));

    let status: GuardStatus = 'submitted';
    let coolingPeriodEnd: string | null = null;

    if (def.coolingPeriodMs > 0) {
      status = 'cooling';
      coolingPeriodEnd = new Date(Date.now() + def.coolingPeriodMs).toISOString();
    } else {
      status = 'awaitingConfirmations';
    }

    const action: GuardAction = {
      id, actionType: request.actionType, status, params: request.params ?? {},
      steps, coolingPeriodEnd, aiAnalysis: null, error: null,
      createdAt: now, updatedAt: now, metadata: {},
    };

    if (def.requiresAiReview) {
      await this.performAiReview(action);
    }

    await this.runMutex(id, async () => {
      this.actions.set(id, action);
      this.dirty = true;
    });

    return action;
  }

  async confirm(
    id: string, confirmationType: ConfirmationType, value?: string, completedBy?: string,
  ): Promise<GuardAction> {
    await this.ensureInit();
    const action = this.actions.get(id);
    if (!action) throw new Error(`Guard action ${id} not found`);

    const def = ACTION_TYPE_DEFINITIONS[action.actionType];

    if (action.status === 'cooling') {
      if (!isCoolingExpired(action.coolingPeriodEnd)) {
        throw new Error('Cannot confirm during cooling period');
      }
      await this.transition(action, 'awaitingConfirmations');
    }

    if (action.status !== 'awaitingConfirmations') {
      throw new Error(`Cannot confirm in status: ${action.status}`);
    }

    const stepIdx = action.steps.findIndex(
      s => s.type === confirmationType && s.completedAt === null,
    );
    if (stepIdx === -1) {
      throw new Error(`No pending step of type: ${confirmationType}`);
    }

    if (confirmationType === 'typeConfirm') {
      if (!value || value.toUpperCase() !== 'CONFIRM') {
        return this.rejectAction(action, 'Type confirmation failed');
      }
    }

    const step = action.steps[stepIdx];
    const now = new Date().toISOString();
    step.completedAt = now;
    step.completedBy = completedBy ?? 'system';
    step.value = value ?? null;

    const allRequiredDone = action.steps
      .filter(s => s.required)
      .every(s => s.completedAt !== null);

    if (allRequiredDone) {
      await this.transition(action, 'approved');
    }

    action.updatedAt = now;
    this.dirty = true;
    return action;
  }

  async getAction(id: string): Promise<GuardAction | null> {
    await this.ensureInit();
    const action = this.actions.get(id);
    if (!action) return null;
    return this.checkExpiry(action);
  }

  async listActions(filter?: Partial<ActionFilter>): Promise<{ actions: GuardAction[]; total: number }> {
    await this.ensureInit();
    let all = Array.from(this.actions.values());

    for (let i = 0; i < all.length; i++) {
      all[i] = this.checkExpiry(all[i]);
    }

    if (filter?.status) {
      all = all.filter(a => a.status === filter.status);
    }
    if (filter?.actionType) {
      all = all.filter(a => a.actionType === filter.actionType);
    }

    all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const total = all.length;
    const limit = filter?.limit ?? 50;
    const offset = filter?.offset ?? 0;
    const actions = all.slice(offset, offset + limit);
    return { actions, total };
  }

  async getStats(): Promise<{
    total: number; byStatus: Record<string, number>;
    byType: Record<string, number>; byRisk: Record<string, number>;
  }> {
    await this.ensureInit();
    const all = Array.from(this.actions.values());
    for (let i = 0; i < all.length; i++) this.checkExpiry(all[i]);

    const byStatus: Record<string, number> = {};
    const byType: Record<string, number> = {};
    const byRisk: Record<string, number> = {};

    for (const a of all) {
      byStatus[a.status] = (byStatus[a.status] ?? 0) + 1;
      byType[a.actionType] = (byType[a.actionType] ?? 0) + 1;
      const def = ACTION_TYPE_DEFINITIONS[a.actionType];
      byRisk[def.riskLevel] = (byRisk[def.riskLevel] ?? 0) + 1;
    }

    return { total: all.length, byStatus, byType, byRisk };
  }

  async deleteAction(id: string): Promise<boolean> {
    await this.ensureInit();
    const existed = this.actions.has(id);
    this.actions.delete(id);
    if (existed) this.dirty = true;
    return existed;
  }

  async flush(): Promise<void> {
    if (!this.dirty) return;
    this.dirty = false;
    const path = join(this.dataDir, 'actions.jsonl');
    const lines: string[] = [];
    for (const action of this.actions.values()) {
      this.checkExpiry(action);
      lines.push(JSON.stringify(action));
    }
    await writeFile(path, lines.join('\n') + '\n', 'utf-8');
  }

  private checkExpiry(action: GuardAction): GuardAction {
    if (action.status === 'cooling') {
      if (action.coolingPeriodEnd && isCoolingExpired(action.coolingPeriodEnd)) {
        const expired: GuardStatus = 'expired';
        action.status = expired;
        action.updatedAt = new Date().toISOString();
        this.dirty = true;
      }
    }
    return action;
  }

  private async transition(action: GuardAction, to: GuardStatus): Promise<void> {
    if (!canTransition(action.status, to)) {
      throw new Error(`Cannot transition from ${action.status} to ${to}`);
    }
    action.status = to;
    action.updatedAt = new Date().toISOString();
  }

  private rejectAction(action: GuardAction, reason: string): GuardAction {
    action.status = 'rejected';
    action.error = reason;
    action.updatedAt = new Date().toISOString();
    this.dirty = true;
    return action;
  }

  private async performAiReview(action: GuardAction): Promise<void> {
    const contractText = typeof action.params.contractText === 'string'
      ? action.params.contractText : '';
    if (!contractText) {
      action.aiAnalysis = 'No contract text provided for review';
      return;
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const system = attempt === 0 ? LEGAL_REVIEW_SYSTEM_PROMPT : LEGAL_REVIEW_RETRY_PROMPT;
        const resp = await this.generate(
          contractText, system, this.config.model, undefined,
          { agentId: 'irreversible-guard', taskType: this.config.taskType as any, maxTokens: 2000, temperature: 0.3 },
        );
        const raw = resp.content.trim().replace(/```json|```/g, '').trim();
        JSON.parse(raw);
        action.aiAnalysis = raw;
        return;
      } catch {
        continue;
      }
    }
    action.aiAnalysis = JSON.stringify({
      riskLevel: 'unknown', summary: 'AI review unavailable after retry',
      riskyClauses: [], recommendation: 'Require human lawyer review',
    });
  }

  private getStepLabel(type: ConfirmationType, index: number): string {
    const labels: Record<ConfirmationType, string> = {
      typeConfirm: `Type CONFIRM to proceed (step ${index + 1})`,
      desktopConfirm: 'Confirm from desktop device',
      mobileApprove: 'Approve from mobile device',
      lawyerReview: 'Legal review by human lawyer',
      backupVerify: 'Verify backup was created',
      reasonRecord: 'Record the reason for this action',
      cooldownWait: 'Wait for cooling period to expire',
    };
    return labels[type];
  }

  private async load(): Promise<void> {
    const path = join(this.dataDir, 'actions.jsonl');
    if (!existsSync(path)) return;
    const content = await readFile(path, 'utf-8');
    const lines = content.split('\n').filter(l => l.trim());
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        const action = GuardActionSchema.parse(parsed);
        this.checkExpiry(action);
        this.actions.set(action.id, action);
      } catch {
        // skip malformed lines
      }
    }
  }

  private async ensureInit(): Promise<void> {
    if (!this.initPromise) await this.init();
    else await this.initPromise;
  }

  private async runMutex<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.mutex.get(key) || Promise.resolve();
    const next = existing.then(fn, fn);
    this.mutex.set(key, next.then(() => {}, () => {}));
    return next;
  }
}
