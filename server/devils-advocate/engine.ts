import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  type DevilsAdvocateResponse, type DecisionRecord,
  type DevilsAdvocateStats, type DevilsAdvocateConfig, type DecisionFilter,
  DecisionRecordSchema, DEFAULT_DEVILS_ADVOCATE_CONFIG,
  generateDecisionId, RISK_LEVELS,
} from './types';
import { DEVILS_ADVOCATE_SYSTEM_PROMPT, DEVILS_ADVOCATE_RETRY_PROMPT } from './prompts';
import { generate as defaultGenerate } from '../ai/router';

const HOME_DIR = process.env.HOME || process.env.USERPROFILE || '~';
const DEFAULT_DATA_DIR = join(HOME_DIR, '.business-os', 'devils-advocate');

type GenerateFn = typeof defaultGenerate;

export class DevilsAdvocateEngine {
  private decisions: Map<string, DecisionRecord> = new Map();
  private config: DevilsAdvocateConfig;
  private dataDir: string;
  private dirty = false;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private initPromise: Promise<void> | null = null;
  private mutex = new Map<string, Promise<void>>();
  private generate: GenerateFn;

  constructor(config?: Partial<DevilsAdvocateConfig>, deps?: { generate?: GenerateFn }) {
    this.config = { ...DEFAULT_DEVILS_ADVOCATE_CONFIG, ...config };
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
    this.decisions.clear();
    this.initPromise = null;
  }

  async challenge(
    recommendation: string,
    context?: string,
    options?: { forceAdvocate?: boolean; agentId?: string },
  ): Promise<DevilsAdvocateResponse> {
    await this.ensureInit();
    const force = options?.forceAdvocate ?? false;

    if (recommendation.length < this.config.trivialThreshold && !force) {
      const id = generateDecisionId();
      const now = new Date().toISOString();
      const response: DevilsAdvocateResponse = {
        id,
        optionA: recommendation,
        optionB: recommendation,
        counterArguments: ['', '', ''],
        riskLevel: 'low',
        finalRecommendation: recommendation,
        wasChallenged: false,
      };
      const record: DecisionRecord = {
        id, timestamp: now, recommendation, context: context ?? '',
        optionA: response.optionA, optionB: response.optionB,
        counterArguments: [...response.counterArguments] as string[],
        riskLevel: response.riskLevel, finalRecommendation: response.finalRecommendation,
        wasChallenged: response.wasChallenged, createdAt: now,
      };
      await this.runMutex(id, async () => {
        this.decisions.set(id, record);
        this.dirty = true;
      });
      return response;
    }

    const prompt = this.buildPrompt(recommendation, context);
    const agentId = options?.agentId ?? 'devils-advocate';

    let jsonStr: string | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const system = attempt === 0 ? DEVILS_ADVOCATE_SYSTEM_PROMPT : DEVILS_ADVOCATE_RETRY_PROMPT;
        const resp = await this.generate(prompt, system, this.config.model, undefined, {
          agentId,
          taskType: this.config.taskType as any,
          maxTokens: 2000,
          temperature: 0.7,
        });
        const raw = resp.content.trim().replace(/```json|```/g, '').trim();
        JSON.parse(raw);
        jsonStr = raw;
        break;
      } catch {
        continue;
      }
    }

    if (!jsonStr) {
      return this.buildErrorResponse(recommendation, context ?? '', 'AI call failed after retry');
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      return this.buildErrorResponse(recommendation, context ?? '', 'Failed to parse AI response');
    }

    const optionA = typeof parsed.optionA === 'string' ? parsed.optionA : recommendation;
    const optionB = typeof parsed.optionB === 'string' ? parsed.optionB : recommendation;
    const rawArgs = parsed.counterArguments;
    const counterArguments: [string, string, string] = Array.isArray(rawArgs) && rawArgs.length >= 3
      ? [String(rawArgs[0] ?? ''), String(rawArgs[1] ?? ''), String(rawArgs[2] ?? '')]
      : ['', '', ''];
    const riskLevel = RISK_LEVELS.includes(parsed.riskLevel as any) ? parsed.riskLevel as 'low' | 'medium' | 'high' | 'critical' : 'low';
    const finalRecommendation = typeof parsed.finalRecommendation === 'string' ? parsed.finalRecommendation : optionA;
    const wasChallenged = counterArguments.some(a => a.length > 0);

    const id = generateDecisionId();
    const now = new Date().toISOString();
    const response: DevilsAdvocateResponse = {
      id, optionA, optionB, counterArguments, riskLevel, finalRecommendation, wasChallenged,
    };
    const record: DecisionRecord = {
      id, timestamp: now, recommendation, context: context ?? '',
      optionA, optionB, counterArguments: [...counterArguments],
      riskLevel, finalRecommendation, wasChallenged, createdAt: now,
    };
    await this.runMutex(id, async () => {
      this.decisions.set(id, record);
      this.dirty = true;
    });
    return response;
  }

  async getDecision(id: string): Promise<DecisionRecord | null> {
    await this.ensureInit();
    return this.decisions.get(id) ?? null;
  }

  async getDecisions(filter?: Partial<DecisionFilter>): Promise<{ decisions: DecisionRecord[]; total: number }> {
    await this.ensureInit();
    const limit = filter?.limit ?? 50;
    const offset = filter?.offset ?? 0;
    const all = Array.from(this.decisions.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const total = all.length;
    const decisions = all.slice(offset, offset + limit);
    return { decisions, total };
  }

  async getStats(): Promise<DevilsAdvocateStats> {
    await this.ensureInit();
    const all = Array.from(this.decisions.values());
    const totalDecisions = all.length;
    const challengedCount = all.filter(d => d.wasChallenged).length;
    const riskDistribution: Record<string, number> = {};
    for (const level of RISK_LEVELS) riskDistribution[level] = 0;
    for (const d of all) {
      const key = d.riskLevel;
      if (RISK_LEVELS.includes(key as any)) riskDistribution[key]++;
    }
    return { totalDecisions, challengedCount, riskDistribution };
  }

  async flush(): Promise<void> {
    if (!this.dirty) return;
    this.dirty = false;
    const path = join(this.dataDir, 'decisions.jsonl');
    const lines: string[] = [];
    for (const record of this.decisions.values()) lines.push(JSON.stringify(record));
    await writeFile(path, lines.join('\n') + '\n', 'utf-8');
  }

  private async buildErrorResponse(recommendation: string, context: string, error: string): Promise<DevilsAdvocateResponse> {
    const id = generateDecisionId();
    const now = new Date().toISOString();
    const response: DevilsAdvocateResponse = {
      id, optionA: recommendation, optionB: recommendation,
      counterArguments: ['', '', ''], riskLevel: 'low',
      finalRecommendation: recommendation, wasChallenged: false, error,
    };
    const record: DecisionRecord = {
      id, timestamp: now, recommendation, context,
      optionA: recommendation, optionB: recommendation,
      counterArguments: ['', '', ''], riskLevel: 'low',
      finalRecommendation: recommendation, wasChallenged: false, error, createdAt: now,
    };
    await this.runMutex(id, async () => {
      this.decisions.set(id, record);
      this.dirty = true;
    });
    return response;
  }

  private buildPrompt(recommendation: string, context?: string): string {
    let prompt = `## Recommendation to challenge\n\n${recommendation}\n`;
    if (context) prompt += `\n## Context\n\n${context}\n`;
    return prompt;
  }

  private async load(): Promise<void> {
    const path = join(this.dataDir, 'decisions.jsonl');
    if (!existsSync(path)) return;
    const content = await readFile(path, 'utf-8');
    const lines = content.split('\n').filter(l => l.trim());
    for (const line of lines) {
      try {
        const parsed = JSON.parse(line);
        const record = DecisionRecordSchema.parse(parsed);
        this.decisions.set(record.id, record);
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
