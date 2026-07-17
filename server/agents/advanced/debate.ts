import { z } from 'zod';
import { generate } from '../../ai/router';

export const DebateParticipantSchema = z.object({
  agentId: z.string().min(1),
  model: z.string().optional(),
  systemPrompt: z.string().optional(),
  persona: z.string().optional(),
});
export type DebateParticipant = z.infer<typeof DebateParticipantSchema>;

export const DebateConfigSchema = z.object({
  topic: z.string().min(1),
  participants: z.array(DebateParticipantSchema).min(2).max(8),
  judge: DebateParticipantSchema,
  rounds: z.number().int().min(1).max(10).default(2),
  maxWordsPerTurn: z.number().int().min(10).max(2000).default(300),
  seedOpinion: z.string().optional(),
  fallbackModel: z.string().optional(),
});
export type DebateConfig = z.infer<typeof DebateConfigSchema>;

const MAX_TRANSCRIPT_CHARS = 50000;

export const DebateTurnSchema = z.object({
  round: z.number().int(),
  agentId: z.string(),
  argument: z.string(),
});
export type DebateTurn = z.infer<typeof DebateTurnSchema>;

export const DebateResultSchema = z.object({
  topic: z.string(),
  rounds: z.number(),
  transcript: z.array(DebateTurnSchema),
  winnerAgentId: z.string().nullable(),
  winningArgument: z.string(),
  judgeRationale: z.string(),
  scoreByAgent: z.record(z.string(), z.number()),
});
export type DebateResult = z.infer<typeof DebateResultSchema>;

async function callAgent(
  participant: DebateParticipant,
  prompt: string,
  system: string | undefined,
  fallbackModel: string | undefined,
): Promise<string> {
  const models = [participant.model, fallbackModel].filter(Boolean) as string[];
  const modelsToTry: (string | undefined)[] = models.length > 0 ? models : [undefined];
  let lastErr: unknown;
  for (const model of modelsToTry) {
    try {
      const resp = await generate(prompt, system ?? participant.systemPrompt ?? undefined, model, undefined, {
        agentId: participant.agentId,
        taskType: 'complex',
      });
      const content = (resp?.content ?? '').trim();
      if (content) return content;
    } catch (err) {
      lastErr = err;
    }
  }
  return lastErr instanceof Error ? `[ERROR] ${lastErr.message}` : '[ERROR] unknown failure';
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function truncateToWords(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return text.trim();
  return words.slice(0, maxWords).join(' ') + ' …';
}

/**
 * Two (or more) participants argue opposing views on a topic across N rounds.
 * A judge agent reviews the full transcript and selects the most persuasive argument.
 */
export class AgentDebateEngine {
  async run(rawConfig: DebateConfig): Promise<DebateResult> {
    const config = DebateConfigSchema.parse(rawConfig);
    const transcript: DebateTurn[] = [];
    const scoreByAgent: Record<string, number> = {};
    config.participants.forEach(p => (scoreByAgent[p.agentId] = 0));

    let priorArguments = config.seedOpinion
      ? `Initial position: ${config.seedOpinion}`
      : '';

    for (let round = 1; round <= config.rounds; round++) {
      for (const participant of config.participants) {
        const stance = config.participants.length === 2
          ? (participant.agentId === config.participants[0].agentId ? 'in FAVOR' : 'in OPPOSITION')
          : `presenting position #${config.participants.indexOf(participant) + 1}`;
        const prompt = [
          `Debate topic: ${config.topic}`,
          `Round ${round} of ${config.rounds}. You are ${stance}.`,
          priorArguments ? `Prior arguments in the debate:\n${priorArguments}` : '',
          `Respond with your argument in at most ${config.maxWordsPerTurn} words. Be concise and persuasive.`,
        ].filter(Boolean).join('\n');

        const argument = truncateToWords(await callAgent(participant, prompt, undefined, config.fallbackModel), config.maxWordsPerTurn);
        transcript.push({ round, agentId: participant.agentId, argument });
        priorArguments += `\n\n[Round ${round}] ${participant.agentId}: ${argument}`;
        // Guard against unbounded transcript growth on long debates
        if (priorArguments.length > MAX_TRANSCRIPT_CHARS) {
          priorArguments = priorArguments.slice(priorArguments.length - MAX_TRANSCRIPT_CHARS);
        }
      }
    }

    const judgePrompt = [
      `You are the judge of a debate on: ${config.topic}`,
      `Full transcript:\n${priorArguments}`,
      `Decide which participant made the most persuasive case.`,
      `Respond in this exact format:`,
      `WINNER: <agentId>`,
      `ARGUMENT: <the winning argument, copied verbatim, max ${config.maxWordsPerTurn} words>`,
      `RATIONALE: <why this argument won, 1-2 sentences>`,
    ].join('\n');

    const judgeRaw = await callAgent(config.judge, judgePrompt, undefined, config.fallbackModel);
    const winnerMatches = [...judgeRaw.matchAll(/WINNER:\s*(\S+)/gi)].map(m => m[1]);
    if (process.env.DEBUG_DEBATE) console.error('JUDGE_RAW:', JSON.stringify(judgeRaw), 'MATCHES:', winnerMatches, 'ROUNDS:', config.rounds, 'PARTS:', config.participants.length, 'TRANSCRIPT_LEN:', transcript.length);
    const argumentMatch = judgeRaw.match(/ARGUMENT:\s*([\s\S]*?)(?=RATIONALE:|$)/i);
    const rationaleMatch = judgeRaw.match(/RATIONALE:\s*([\s\S]*)/i);

    // Resolve winner: first named participant that exists; ties broken by participant order
    let winnerAgentId: string | null = null;
    for (const candidate of winnerMatches) {
      const found = config.participants.find(p => p.agentId === candidate);
      if (found) { winnerAgentId = found.agentId; break; }
    }
    // Fallback: judge named an unknown id — match by substring containment
    if (!winnerAgentId && winnerMatches.length > 0) {
      const cand = winnerMatches[0].toLowerCase();
      const hit = config.participants.find(p => p.agentId.toLowerCase().includes(cand) || cand.includes(p.agentId.toLowerCase()));
      if (hit) winnerAgentId = hit.agentId;
    }

    const winningArgument = argumentMatch ? argumentMatch[1].trim() : '';
    const judgeRationale = rationaleMatch ? rationaleMatch[1].trim() : judgeRaw;

    if (winnerAgentId && winnerAgentId in scoreByAgent) {
      scoreByAgent[winnerAgentId] = 1;
    }
    // No valid winner resolved (judge failed, unnamed, or unknown id) — award to last speaker
    if ((!winnerAgentId || !(winnerAgentId in scoreByAgent)) && transcript.length > 0) {
      winnerAgentId = transcript[transcript.length - 1].agentId;
      scoreByAgent[winnerAgentId] = 1;
    }

    return DebateResultSchema.parse({
      topic: config.topic,
      rounds: config.rounds,
      transcript,
      winnerAgentId,
      winningArgument,
      judgeRationale,
      scoreByAgent,
    });
  }
}

export const agentDebateEngine = new AgentDebateEngine();
