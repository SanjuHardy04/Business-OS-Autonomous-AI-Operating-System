import { getConfig, getScores, getLatestScores, addRecommendation, updateRecommendation, getRecommendations } from './store';
import { checkPerfectPlayer } from './drift';
import type { ModelScore, Recommendation, TaskType } from './types';
import { generateId } from './types';
import { calculateRankings } from './scorer';

export function generateRecommendations(): Recommendation[] {
  const config = getConfig();
  const latestScores = getLatestScores();
  const ranked = calculateRankings(latestScores);
  const recs: Recommendation[] = [];
  const existingPending = getRecommendations('pending');

  const taskTypes: TaskType[] = ['micro', 'tiny', 'brief', 'normal', 'long', 'complex'];

  for (const taskType of taskTypes) {
    const taskScores = ranked.filter(s => s.taskType === taskType && s.rank > 0);
    taskScores.sort((a, b) => a.rank - b.rank);

    if (taskScores.length < 2) continue;

    const topModel = taskScores[0];
    const worstModel = taskScores[taskScores.length - 1];

    const alreadyPending = existingPending.some(
      r => r.model === worstModel.model && r.taskType === taskType && r.status === 'pending'
    );
    if (alreadyPending) continue;

    if (worstModel.totalScore < 40 && config.autoDemoteEnabled) {
      const humanReviewPending = existingPending.some(
        r => r.model === worstModel.model && r.taskType === taskType && r.type === 'investigate'
      );
      if (!humanReviewPending) {
        recs.push({
          id: generateId('rec'),
          type: 'demote',
          model: worstModel.model,
          taskType,
          fromTier: worstModel.rank,
          toTier: taskScores.length,
          replacementModel: topModel.model,
          rationale: `${worstModel.model} scored ${worstModel.totalScore} on ${taskType} tasks (below 40 threshold). Auto-demoting. Top model: ${topModel.model} at ${topModel.totalScore}.`,
          scoreBefore: worstModel.totalScore,
          scoreAfter: topModel.totalScore,
          status: 'auto-applied',
          timestamp: new Date().toISOString(),
        });
      }
    }

    if (worstModel.totalScore >= 60 && worstModel.totalScore < 75 && config.autoDemoteEnabled) {
      recs.push({
        id: generateId('rec'),
        type: 'swap',
        model: worstModel.model,
        taskType,
        fromTier: worstModel.rank,
        toTier: taskScores.length,
        replacementModel: topModel.model,
        rationale: `${worstModel.model} scored ${worstModel.totalScore} on ${taskType} (yellow zone). Consider swapping to ${topModel.model} at ${topModel.totalScore}.`,
        scoreBefore: worstModel.totalScore,
        scoreAfter: topModel.totalScore,
        status: 'pending',
        timestamp: new Date().toISOString(),
      });
    }

    const topCheck = checkPerfectPlayer(topModel, config.perfectPlayerThreshold);
    if (topCheck.suspicious) {
      recs.push({
        id: generateId('rec'),
        type: 'investigate',
        model: topModel.model,
        taskType,
        rationale: topCheck.reason,
        status: 'pending',
        timestamp: new Date().toISOString(),
      });
    }
  }

  const seen = new Set<string>();
  for (const rec of recs) {
    const key = `${rec.model}|${rec.taskType}|${rec.type}`;
    if (!seen.has(key)) {
      seen.add(key);
      addRecommendation(rec);
    }
  }

  return recs;
}

export function approveRecommendation(id: string): Recommendation | null {
  const updated = updateRecommendation(id, { status: 'approved', decidedAt: new Date().toISOString() });
  return updated;
}

export function rejectRecommendation(id: string): Recommendation | null {
  const updated = updateRecommendation(id, { status: 'rejected', decidedAt: new Date().toISOString() });
  return updated;
}

export function autoApplyDemotions(scores: ModelScore[]): { applied: number; details: string[] } {
  const config = getConfig();
  if (!config.autoDemoteEnabled) return { applied: 0, details: [] };

  const grouped = new Map<string, ModelScore[]>();
  for (const s of scores) {
    const key = s.taskType;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(s);
  }

  const details: string[] = [];
  let applied = 0;

  for (const [, group] of grouped) {
    group.sort((a, b) => a.totalScore - b.totalScore);
    for (const s of group) {
      if (s.totalScore < 40) {
        applied++;
        details.push(`auto-demoted ${s.model} on ${s.taskType} (score: ${s.totalScore})`);
        const rec: Recommendation = {
          id: generateId('rec'),
          type: 'demote',
          model: s.model,
          taskType: s.taskType,
          fromTier: s.rank,
          rationale: `Auto-demotion: score ${s.totalScore} < 40 on ${s.taskType}`,
          status: 'auto-applied',
          timestamp: new Date().toISOString(),
        };
        addRecommendation(rec);
      } else if (s.totalScore >= 60 && s.totalScore < 75) {
        const existingPending = getRecommendations('pending');
        const alreadyPending = existingPending.some(
          r => r.model === s.model && r.taskType === s.taskType && r.type === 'swap'
        );
        if (!alreadyPending) {
          const rec: Recommendation = {
            id: generateId('rec'),
            type: 'swap',
            model: s.model,
            taskType: s.taskType,
            fromTier: s.rank,
            rationale: `Score ${s.totalScore} in yellow zone for ${s.taskType} - consider replacement`,
            scoreBefore: s.totalScore,
            status: 'pending',
            timestamp: new Date().toISOString(),
          };
          addRecommendation(rec);
          details.push(`queued swap recommendation for ${s.model} on ${s.taskType}`);
        }
      }
    }
  }

  return { applied, details };
}
