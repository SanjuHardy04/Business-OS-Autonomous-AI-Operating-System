import { PromptDeployConfig, PromptMetadata, AssembledPrompt, PromptTestResult } from './types';
import { PromptStore, promptStore } from './store';

export interface DeployPlan {
  targetVersion: string;
  rollbackVersion: string | null;
  canaryPercent: number;
  strategy: 'immediate' | 'canary' | 'rolling';
  affectedPrompts: string[];
  reason: string;
  createdAt: string;
}

export interface DeployResult {
  success: boolean;
  plan: DeployPlan;
  deployedAt: string;
  canaryPassed: boolean | null;
  testScoreBefore: number | null;
  testScoreAfter: number | null;
  rollbackTriggered: boolean;
  errors: string[];
}

export class PromptMigration {
  private store: PromptStore;

  constructor(store: PromptStore) {
    this.store = store;
  }

  createDeployPlan(
    targetVersion: string,
    reason: string,
    strategy: 'immediate' | 'canary' | 'rolling' = 'immediate',
    canaryPercent: number = 0,
  ): DeployPlan {
    const metadata = this.store.getPromptMetadata();
    const currentVersion = this.getCurrentVersion(metadata);

    return {
      targetVersion,
      rollbackVersion: currentVersion,
      canaryPercent,
      strategy,
      affectedPrompts: metadata.map(m => m.id),
      reason,
      createdAt: new Date().toISOString(),
    };
  }

  private getCurrentVersion(metadata: PromptMetadata[]): string | null {
    if (metadata.length === 0) return null;
    const versions = metadata.map(m => m.version).filter(Boolean);
    if (versions.length === 0) return null;
    return versions[0];
  }

  executeDeploy(plan: DeployPlan): DeployResult {
    const deployedAt = new Date().toISOString();
    const errors: string[] = [];

    const beforeScore = this.getAggregateTestScore();

    const canaryPassed = plan.canaryPercent > 0
      ? this.runCanary(plan.canaryPercent, plan.targetVersion)
      : null;

    if (plan.canaryPercent > 0 && !canaryPassed) {
      errors.push('Canary check failed — deployment aborted');
    }

    if (errors.length === 0) {
      const success = this.applyVersionUpgrade(plan.affectedPrompts, plan.targetVersion);
      if (!success) {
        errors.push('Failed to apply version upgrade to prompts');
      }
    }

    const afterScore = errors.length === 0 ? this.getAggregateTestScore() : null;

    let rollbackTriggered = false;
    if (errors.length > 0 && plan.rollbackVersion) {
      const rollbackSuccess = this.rollback(plan.rollbackVersion, plan.affectedPrompts);
      if (rollbackSuccess) {
        rollbackTriggered = true;
      } else {
        errors.push('Rollback failed — manual intervention required');
      }
    }

    const config: PromptDeployConfig = {
      targetVersion: plan.targetVersion,
      canaryPercent: plan.canaryPercent,
      rollbackVersion: plan.rollbackVersion || undefined,
      deployStrategy: plan.strategy,
      createdAt: plan.createdAt,
      deployedAt,
      status: errors.length === 0 ? 'active' : rollbackTriggered ? 'rolled-back' : 'failed',
    };

    this.store.logVersionChange({
      from: plan.rollbackVersion || 'none',
      to: plan.targetVersion,
      agentId: '__system__',
      reason: plan.reason,
      timestamp: deployedAt,
    });

    return {
      success: errors.length === 0,
      plan,
      deployedAt,
      canaryPassed,
      testScoreBefore: beforeScore,
      testScoreAfter: afterScore,
      rollbackTriggered,
      errors,
    };
  }

  private applyVersionUpgrade(promptIds: string[], targetVersion: string): boolean {
    try {
      const metadata = this.store.getPromptMetadata();
      let updated = false;
      const newMetadata = metadata.map(m => {
        if (promptIds.includes(m.id)) {
          updated = true;
          return { ...m, version: targetVersion, updatedAt: new Date().toISOString() };
        }
        return m;
      });
      if (updated) {
        return this.store.savePromptMetadata(newMetadata);
      }
      return true;
    } catch {
      return false;
    }
  }

  rollback(version: string, promptIds: string[]): boolean {
    return this.applyVersionUpgrade(promptIds, version);
  }

  private runCanary(percent: number, targetVersion: string): boolean {
    const metadata = this.store.getPromptMetadata();
    const canaryCount = Math.max(1, Math.floor(metadata.length * (percent / 100)));
    const canaryPrompts = metadata.slice(0, canaryCount);

    const success = this.applyVersionUpgrade(
      canaryPrompts.map(m => m.id),
      targetVersion,
    );

    if (!success) return false;

    const afterScore = this.getAggregateTestScore();
    const beforeScore = this.store.getLatestTestResult('__aggregate__');

    if (afterScore !== null && beforeScore !== null) {
      if (afterScore < (beforeScore.score * 0.95)) {
        this.rollback(metadata[0]?.version || 'v1', canaryPrompts.map(m => m.id));
        return false;
      }
    }

    return true;
  }

  private getAggregateTestScore(): number | null {
    const testResults = this.store.getTestResults();
    if (testResults.length === 0) return null;

    const latestByPromptId = new Map<string, PromptTestResult>();
    for (const r of testResults) {
      latestByPromptId.set(r.promptId, r);
    }

    const scores = Array.from(latestByPromptId.values()).map(r => r.score);
    if (scores.length === 0) return null;

    return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  }

  versionCompare(a: string, b: string): number {
    const parseVersion = (v: string): number[] => {
      const cleaned = v.replace(/^v/, '');
      return cleaned.split('.').map(Number).filter(n => !isNaN(n));
    };
    const aParts = parseVersion(a);
    const bParts = parseVersion(b);
    for (let i = 0; i < Math.max(aParts.length, bParts.length); i++) {
      const aNum = aParts[i] || 0;
      const bNum = bParts[i] || 0;
      if (aNum !== bNum) return aNum - bNum;
    }
    return 0;
  }
}

export const promptMigration = new PromptMigration(promptStore);
