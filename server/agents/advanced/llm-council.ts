import { z } from 'zod';
import { generate } from '../../ai/router';

// ─── Types (Zod) ────────────────────────────────────────────────

export const CouncilMemberSchema = z.object({
  id: z.string().min(1),
  model: z.string().optional(),
  systemPrompt: z.string().optional(),
  weight: z.number().min(0).max(10).default(1),
});
export type CouncilMember = z.infer<typeof CouncilMemberSchema>;

export const CouncilQuerySchema = z.object({
  prompt: z.string().min(1),
  members: z.array(CouncilMemberSchema).min(1).max(10),
  chairman: CouncilMemberSchema.optional(),
  maxAnswerWords: z.number().int().min(10).max(5000).default(500),
  maxReviewWords: z.number().int().min(10).max(2000).default(200),
  memberTimeoutMs: z.number().int().positive().max(120000).default(30000),
  fallbackModel: z.string().optional(),
});
export type CouncilQuery = z.infer<typeof CouncilQuerySchema>;

export const MemberAnswerSchema = z.object({
  memberId: z.string(),
  model: z.string().nullable(),
  answer: z.string(),
  latencyMs: z.number().int().nonnegative(),
  status: z.enum(['ok', 'error', 'timeout']),
  error: z.string().nullable(),
});
export type MemberAnswer = z.infer<typeof MemberAnswerSchema>;

export const CouncilReviewSchema = z.object({
  reviewerId: z.string(),
  targetId: z.string(),
  score: z.number().min(0).max(10),
  critique: z.string(),
  latencyMs: z.number().int().nonnegative(),
});
export type CouncilReview = z.infer<typeof CouncilReviewSchema>;

export const CouncilConsensusSchema = z.enum(['consensus', 'majority', 'split', 'unknown']);
export type CouncilConsensus = z.infer<typeof CouncilConsensusSchema>;

export const CouncilVerdictSchema = z.object({
  query: z.string(),
  consensus: CouncilConsensusSchema,
  confidence: z.number().min(0).max(1),
  synthesizedAnswer: z.string(),
  chairmanRationale: z.string(),
  memberAnswers: z.array(MemberAnswerSchema),
  reviews: z.array(CouncilReviewSchema),
  scores: z.record(z.string(), z.number()),
  dissentingViews: z.array(z.string()),
  durationMs: z.number().int().nonnegative(),
});
export type CouncilVerdict = z.infer<typeof CouncilVerdictSchema>;

export const CouncilSessionSchema = z.object({
  id: z.string(),
  query: CouncilQuerySchema,
  verdict: CouncilVerdictSchema.nullable(),
  status: z.enum(['created', 'running', 'completed', 'failed', 'aborted']),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
  error: z.string().nullable(),
});
export type CouncilSession = z.infer<typeof CouncilSessionSchema>;

export const CouncilStatsSchema = z.object({
  totalSessions: z.number().int().nonnegative(),
  totalOk: z.number().int().nonnegative(),
  totalErrors: z.number().int().nonnegative(),
  totalMembers: z.number().int().nonnegative(),
  totalReviews: z.number().int().nonnegative(),
  lastDurationMs: z.number().int().nonnegative(),
  lastConsensus: CouncilConsensusSchema.nullable(),
});
export type CouncilStats = z.infer<typeof CouncilStatsSchema>;

export const CouncilHealthSchema = z.object({
  status: z.enum(['healthy', 'degraded', 'critical']),
  totalSessions: z.number().int().nonnegative(),
  lastErrorRate: z.number().min(0).max(1),
});
export type CouncilHealth = z.infer<typeof CouncilHealthSchema>;

const DEFAULT_CONFIG = {
  maxSessions: 100,
};

// ─── ID generator ────────────────────────────────────────────────

let _idCounter = 0;
function nextId(prefix: string): string {
  return `${prefix}_${Date.now()}_${++_idCounter}`;
}

// ─── Helper: call a single member ────────────────────────────────

async function callMember(
  member: CouncilMember,
  prompt: string,
  system: string | undefined,
  fallbackModel: string | undefined,
  timeoutMs: number,
): Promise<MemberAnswer> {
  const start = Date.now();
  const models = [member.model, fallbackModel].filter(Boolean) as string[];
  const modelsToTry = models.length > 0 ? models : [undefined];
  let lastErr: unknown;
  for (const model of modelsToTry) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const resp = await generate(prompt, system ?? member.systemPrompt ?? undefined, model, undefined, {
          agentId: member.id,
          taskType: 'complex',
          signal: controller.signal,
        } as any);
        const content = (resp?.content ?? '').trim();
        if (content) {
          return {
            memberId: member.id,
            model: model ?? null,
            answer: content,
            latencyMs: Date.now() - start,
            status: 'ok',
            error: null,
          };
        }
      } finally {
        clearTimeout(timer);
      }
    } catch (err: any) {
      lastErr = err;
      if (err?.name === 'AbortError') {
        return {
          memberId: member.id,
          model: member.model ?? null,
          answer: '',
          latencyMs: Date.now() - start,
          status: 'timeout',
          error: `Timeout after ${timeoutMs}ms`,
        };
      }
    }
  }
  return {
    memberId: member.id,
    model: member.model ?? null,
    answer: '',
    latencyMs: Date.now() - start,
    status: 'error',
    error: lastErr instanceof Error ? lastErr.message : 'Unknown error',
  };
}

// ─── Helper: word-level answer scoring (heuristic) ───────────────

function scoreAnswer(answer: string, weight: number, peerLengths: number[]): number {
  const trimmed = answer.trim();
  if (!trimmed) return 0;
  const len = trimmed.length;
  const maxLen = peerLengths.length ? Math.max(...peerLengths, 1) : 1;
  const lengthScore = Math.min(1, Math.log10(len + 1) / Math.log10(maxLen + 1));
  const hasJsonMarker = /"confidence"\s*:\s*([0-9](?:\.[0-9]+)?)/.test(trimmed);
  const base = hasJsonMarker ? 0.8 + lengthScore * 0.2 : 0.3 + lengthScore * 0.7;
  return Math.min(1, Math.max(0, base * Math.min(1, Math.max(0.1, weight))));
}

// ─── Council Engine ──────────────────────────────────────────────

export class CouncilEngine {
  private sessions: Map<string, CouncilSession> = new Map();
  private config = { ...DEFAULT_CONFIG };

  // ── Session CRUD ────────────────────────────────────────────

  createSession(query: CouncilQuery): CouncilSession {
    const parsed = CouncilQuerySchema.parse(query);
    if (this.sessions.size >= this.config.maxSessions) {
      // Evict oldest completed session
      const oldest = [...this.sessions.values()]
        .filter(s => s.status === 'completed' || s.status === 'failed')
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
      if (oldest) this.sessions.delete(oldest.id);
    }
    const session: CouncilSession = {
      id: nextId('council'),
      query: parsed,
      verdict: null,
      status: 'created',
      createdAt: new Date().toISOString(),
      completedAt: null,
      error: null,
    };
    this.sessions.set(session.id, session);
    return session;
  }

  getSession(id: string): CouncilSession | undefined {
    return this.sessions.get(id);
  }

  listSessions(): CouncilSession[] {
    return [...this.sessions.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  deleteSession(id: string): boolean {
    return this.sessions.delete(id);
  }

  // ── Stage 1: Independent generation ─────────────────────────

  private async stage1(query: CouncilQuery): Promise<{ answers: MemberAnswer[]; peerLengths: number[] }> {
    const results = await Promise.allSettled(
      query.members.map(m =>
        callMember(m, query.prompt, m.systemPrompt, query.fallbackModel, query.memberTimeoutMs),
      ),
    );
    const answers: MemberAnswer[] = results.map((r, i) =>
      r.status === 'fulfilled'
        ? r.value
        : {
            memberId: query.members[i].id,
            model: query.members[i].model ?? null,
            answer: '',
            latencyMs: 0,
            status: 'error' as const,
            error: r.reason instanceof Error ? r.reason.message : 'Unknown error',
          },
    );
    const peerLengths = answers.filter(a => a.status === 'ok').map(a => a.answer.length);
    return { answers, peerLengths };
  }

  // ── Stage 2: Cross-review ───────────────────────────────────

  private async stage2(query: CouncilQuery, answers: MemberAnswer[], peerLengths: number[]): Promise<{
    reviews: CouncilReview[];
    scores: Record<string, number>;
  }> {
    const okAnswers = answers.filter(a => a.status === 'ok');
    const scores: Record<string, number> = {};
    for (const a of okAnswers) {
      const member = query.members.find(m => m.id === a.memberId);
      scores[a.memberId] = scoreAnswer(a.answer, member?.weight ?? 1, peerLengths);
    }

    // Generate reviews via LLM for each pair (reviewer reviews targets)
    const reviewPromises: Promise<CouncilReview | null>[] = [];
    for (const reviewer of okAnswers) {
      for (const target of okAnswers) {
        if (reviewer.memberId === target.memberId) continue;
        const reviewerMember = query.members.find(m => m.id === reviewer.memberId);
        reviewPromises.push(
          this.generateReview(
            reviewerMember!,
            query.prompt,
            target.memberId,
            target.answer,
            query.fallbackModel,
            query.memberTimeoutMs,
            query.maxReviewWords,
          ),
        );
      }
    }
    const reviewResults = await Promise.allSettled(reviewPromises);
    const reviews: CouncilReview[] = reviewResults
      .map(r => (r.status === 'fulfilled' ? r.value : null))
      .filter((r): r is CouncilReview => r !== null);

    // Average review scores into per-member scores
    const reviewScores: Record<string, number[]> = {};
    for (const r of reviews) {
      if (!reviewScores[r.targetId]) reviewScores[r.targetId] = [];
      reviewScores[r.targetId].push(r.score);
    }
    for (const [id, sc] of Object.entries(reviewScores)) {
      const avg = sc.reduce((a, b) => a + b, 0) / sc.length;
      scores[id] = (scores[id] ?? 0) * 0.5 + (avg / 10) * 0.5;
    }

    return { reviews, scores };
  }

  private async generateReview(
    reviewer: CouncilMember,
    prompt: string,
    targetId: string,
    targetAnswer: string,
    fallbackModel: string | undefined,
    timeoutMs: number,
    maxWords: number,
  ): Promise<CouncilReview | null> {
    const start = Date.now();
    const reviewPrompt = [
      `Original query: "${prompt}"`,
      `\nAnswer by ${targetId}: "${targetAnswer.slice(0, 2000)}"`,
      `\nReview this answer for clarity, accuracy, and relevance.`,
      `Rate it 0-10 (10 = perfect) and provide constructive critique.`,
      `Respond EXACTLY in this format:`,
      `SCORE: <0-10>`,
      `CRITIQUE: <your critique, max ${maxWords} words>`,
    ].join('\n');

    try {
      const resp = await generate(
        reviewPrompt,
        reviewer.systemPrompt ?? `You are a constructive reviewer. Be fair and specific.`,
        reviewer.model ?? fallbackModel,
        undefined,
        { agentId: reviewer.id, taskType: 'complex' } as any,
      );
      const content = (resp?.content ?? '').trim();
      if (!content) return null;

      const scoreMatch = content.match(/SCORE:\s*([0-9]+(?:\.[0-9]+)?)/i);
      const critiqueMatch = content.match(/CRITIQUE:\s*(.+)/is);
      const score = scoreMatch ? Math.min(10, Math.max(0, parseFloat(scoreMatch[1]))) : 5;

      return {
        reviewerId: reviewer.id,
        targetId,
        score,
        critique: critiqueMatch?.[1]?.trim()?.slice(0, 2000) ?? 'No critique provided.',
        latencyMs: Date.now() - start,
      };
    } catch {
      return {
        reviewerId: reviewer.id,
        targetId,
        score: 5,
        critique: 'Review generation failed.',
        latencyMs: Date.now() - start,
      };
    }
  }

  // ── Stage 3: Chairman synthesis ─────────────────────────────

  private async stage3(
    query: CouncilQuery,
    answers: MemberAnswer[],
    reviews: CouncilReview[],
    scores: Record<string, number>,
  ): Promise<CouncilVerdict> {
    const chairman = query.chairman ?? query.members[0];
    const okAnswers = answers.filter(a => a.status === 'ok');
    const errors = answers.filter(a => a.status !== 'ok');

    // Determine consensus type
    const uniqueAnswers = new Set(okAnswers.map(a => a.answer.slice(0, 100)));
    const consensus: CouncilConsensus =
      okAnswers.length === 0
        ? 'unknown'
        : okAnswers.length === 1
          ? 'consensus'
          : uniqueAnswers.size <= Math.ceil(okAnswers.length / 2)
            ? 'consensus'
            : uniqueAnswers.size <= okAnswers.length * 0.75
              ? 'majority'
              : 'split';

    // Build synthesis prompt
    const answersBlock = okAnswers
      .map(a => `--- ${a.memberId} (score: ${(scores[a.memberId] ?? 0).toFixed(2)}) ---\n${a.answer}`)
      .join('\n\n');

    const reviewsBlock = reviews
      .map(r => `${r.reviewerId} reviewed ${r.targetId}: ${r.score}/10 — ${r.critique}`)
      .join('\n');

    const synthesisPrompt = [
      `You are the chairman of a council of AI agents. Synthesize their answers into a final verdict.`,
      `\nQuery: "${query.prompt}"`,
      `\nMember answers with scores:\n${answersBlock}`,
      reviews.length > 0 ? `\nCross-reviews:\n${reviewsBlock}` : '',
      errors.length > 0
        ? `\nMembers that failed: ${errors.map(e => e.memberId).join(', ')}`
        : '',
      `\nProvide:`,
      `SYNTHESIS: <consensus answer, max 1000 words>`,
      `CONFIDENCE: <0.0-1.0>`,
      `CONSENSUS: ${consensus}`,
      `RATIONALE: <why this is the best answer>`,
      `DISSENT: <any alternative viewpoints or reservations, or "None">`,
    ]
      .filter(Boolean)
      .join('\n');

    const start = Date.now();
    let synthesizedAnswer = '';
    let chairmanRationale = '';
    let confidence = 0.5;
    const dissentingViews: string[] = [];

    try {
      const resp = await generate(
        synthesisPrompt,
        chairman.systemPrompt ?? `You are a wise council chairman who synthesizes diverse viewpoints into a single coherent answer.`,
        chairman.model ?? query.fallbackModel,
        undefined,
        { agentId: 'chairman', taskType: 'complex' } as any,
      );
      const content = (resp?.content ?? '').trim();

      const synthesisMatch = content.match(/SYNTHESIS:\s*(.+?)(?=CONFIDENCE:|CONSENSUS:|RATIONALE:|DISSENT:|$)/is);
      const confidenceMatch = content.match(/CONFIDENCE:\s*([0-9](?:\.[0-9]+)?)/i);
      const rationaleMatch = content.match(/RATIONALE:\s*(.+?)(?=DISSENT:|$)/is);
      const dissentMatch = content.match(/DISSENT:\s*(.+?)$/is);

      synthesizedAnswer = synthesisMatch?.[1]?.trim() ?? (okAnswers.map(a => a.answer).join('\n\n---\n\n') || 'Council failed to produce a synthesis.');
      confidence = confidenceMatch ? Math.min(1, Math.max(0, parseFloat(confidenceMatch[1]))) : 0.5;
      chairmanRationale = rationaleMatch?.[1]?.trim() ?? 'No rationale provided.';
      const dissent = dissentMatch?.[1]?.trim();
      if (dissent && !/none/i.test(dissent)) {
        dissentingViews.push(dissent);
      }
    } catch {
      synthesizedAnswer = okAnswers.map(a => a.answer).join('\n\n---\n\n') || 'Synthesis failed.';
      confidence = 0;
      chairmanRationale = 'Synthesis generation failed.';
    }

    const durationMs = Date.now() - start + answers.reduce((s, a) => s + a.latencyMs, 0);

    return {
      query: query.prompt,
      consensus,
      confidence,
      synthesizedAnswer,
      chairmanRationale,
      memberAnswers: answers,
      reviews,
      scores,
      dissentingViews,
      durationMs,
    };
  }

  // ── Internal: run pipeline on an existing session ────────────

  private async executeRun(session: CouncilSession): Promise<void> {
    session.status = 'running';
    try {
      const query = session.query;
      const { answers, peerLengths } = await this.stage1(query);

      let reviews: CouncilReview[] = [];
      let scores: Record<string, string | number> = {};
      if (answers.filter(a => a.status === 'ok').length >= 2) {
        const stage2Result = await this.stage2(query, answers, peerLengths);
        reviews = stage2Result.reviews;
        scores = stage2Result.scores as Record<string, number>;
      } else if (answers.filter(a => a.status === 'ok').length === 1) {
        const ok = answers.find(a => a.status === 'ok')!;
        const pl = [ok.answer.length];
        const member = query.members.find(m => m.id === ok.memberId);
        scores = { [ok.memberId]: scoreAnswer(ok.answer, member?.weight ?? 1, pl) };
      }

      const verdict = await this.stage3(query, answers, reviews, scores as Record<string, number>);
      session.verdict = verdict;
      session.status = 'completed';
      session.completedAt = new Date().toISOString();
    } catch (err: any) {
      session.status = 'failed';
      session.error = err instanceof Error ? err.message : 'Unknown error';
    }
  }

  // ── Run full council (creates new session) ──────────────────

  async run(rawQuery: CouncilQuery): Promise<CouncilSession> {
    const session = this.createSession(rawQuery);
    await this.executeRun(session);
    return session;
  }

  // ── Run full council on existing session ────────────────────

  async runSession(id: string): Promise<CouncilSession> {
    const session = this.sessions.get(id);
    if (!session) throw new Error(`Session ${id} not found`);
    if (session.status !== 'created') throw new Error(`Session already ${session.status}`);
    await this.executeRun(session);
    return session;
  }

  // ── Analysis ─────────────────────────────────────────────────

  analyze(sessionIds?: string[]): CouncilVerdict[] {
    const sessions = sessionIds
      ? sessionIds.map(id => this.sessions.get(id)).filter((s): s is CouncilSession => !!s)
      : [...this.sessions.values()];
    return sessions
      .filter(s => s.verdict)
      .map(s => s.verdict!);
  }

  // ── Leaderboard ──────────────────────────────────────────────

  leaderboard(): { memberId: string; sessions: number; avgScore: number; wins: number }[] {
    const memberStats = new Map<string, { sessions: number; totalScore: number; wins: number }>();
    for (const session of this.sessions.values()) {
      if (!session.verdict) continue;
      for (const answer of session.verdict.memberAnswers) {
        if (answer.status !== 'ok') continue;
        const existing = memberStats.get(answer.memberId) ?? { sessions: 0, totalScore: 0, wins: 0 };
        existing.sessions++;
        existing.totalScore += session.verdict.scores[answer.memberId] ?? 0;
        // A "win" is having the highest score in the session
        const bestScore = Math.max(...Object.values(session.verdict.scores));
        if ((session.verdict.scores[answer.memberId] ?? 0) >= bestScore) {
          existing.wins++;
        }
        memberStats.set(answer.memberId, existing);
      }
    }
    return [...memberStats.entries()]
      .map(([memberId, stats]) => ({
        memberId,
        sessions: stats.sessions,
        avgScore: stats.sessions > 0 ? stats.totalScore / stats.sessions : 0,
        wins: stats.wins,
      }))
      .sort((a, b) => b.avgScore - a.avgScore);
  }

  // ── Stats ────────────────────────────────────────────────────

  getStats(): CouncilStats {
    const sessions = [...this.sessions.values()];
    const completed = sessions.filter(s => s.status === 'completed');
    const last = completed[completed.length - 1];
    let totalReviews = 0;
    let totalMembers = 0;
    for (const s of sessions) {
      if (s.verdict) {
        totalMembers += s.verdict.memberAnswers.length;
        totalReviews += s.verdict.reviews.length;
      }
    }
    return {
      totalSessions: sessions.length,
      totalOk: completed.length,
      totalErrors: sessions.filter(s => s.status === 'failed').length,
      totalMembers,
      totalReviews,
      lastDurationMs: last?.verdict?.durationMs ?? 0,
      lastConsensus: last?.verdict?.consensus ?? null,
    };
  }

  // ── Health ───────────────────────────────────────────────────

  getHealth(): CouncilHealth {
    const stats = this.getStats();
    const total = stats.totalOk + stats.totalErrors;
    const errorRate = total > 0 ? stats.totalErrors / total : 0;
    const status: CouncilHealth['status'] =
      errorRate > 0.5 ? 'critical' : errorRate > 0.2 ? 'degraded' : 'healthy';
    return { status, totalSessions: stats.totalSessions, lastErrorRate: errorRate };
  }

  // ── Config ───────────────────────────────────────────────────

  updateConfig(partial: Partial<typeof DEFAULT_CONFIG>): void {
    if (partial.maxSessions !== undefined) {
      this.config.maxSessions = Math.max(1, partial.maxSessions);
    }
  }

  getConfig(): typeof DEFAULT_CONFIG {
    return { ...this.config };
  }

  // ── Export / Import ──────────────────────────────────────────

  exportState(): CouncilSession[] {
    return [...this.sessions.values()];
  }

  importState(sessions: CouncilSession[]): number {
    let count = 0;
    for (const s of sessions) {
      const parsed = CouncilSessionSchema.safeParse(s);
      if (parsed.success && !this.sessions.has(parsed.data.id)) {
        this.sessions.set(parsed.data.id, parsed.data);
        count++;
      }
    }
    return count;
  }

  // ── Reset (test support) ─────────────────────────────────────

  _reset(): void {
    this.sessions.clear();
    this.config = { ...DEFAULT_CONFIG };
  }
}

export const councilEngine = new CouncilEngine();
