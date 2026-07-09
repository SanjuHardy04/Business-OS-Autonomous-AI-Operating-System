import { PromptTester, promptTester } from './testing';
import { allTestSuites } from './test-seeds';
import { promptEngine } from './engine';
import { promptStore } from './store';
import { promptCache } from './cache';

export interface TestRunReport {
  timestamp: string;
  suitesRun: number;
  totalTests: number;
  totalPassed: number;
  totalFailed: number;
  aggregateScore: number;
  regressionDetected: boolean;
  failures: Array<{ suiteName: string; testName: string; errors: string[] }>;
  durationMs: number;
  previousScore: number | null;
}

export class TestRunner {
  private tester: PromptTester;

  constructor(tester: PromptTester = promptTester) {
    this.tester = tester;
  }

  async runAll(): Promise<TestRunReport> {
    const start = Date.now();
    console.log(`[PromptTestRunner] Running ${allTestSuites.length} suites...`);

    const previousResult = promptStore.getLatestTestResult('__aggregate__');
    const previousScore = previousResult?.score ?? null;

    await new Promise<void>(resolve => setImmediate(resolve));
    const { results, aggregateScore, regressionDetected } = this.tester.runAllSuites(allTestSuites);

    const totalTests = results.reduce((a, r) => a + r.total, 0);
    const totalPassed = results.reduce((a, r) => a + r.passed, 0);
    const totalFailed = totalTests - totalPassed;

    const failures: TestRunReport['failures'] = [];
    for (const result of results) {
      for (const detail of result.details) {
        if (!detail.passed) {
          failures.push({
            suiteName: result.suiteName,
            testName: detail.testName,
            errors: detail.errors,
          });
        }
      }
    }

    const durationMs = Date.now() - start;

    console.log(`[PromptTestRunner] Done: ${totalPassed}/${totalTests} passed (${aggregateScore}%)`);
    if (failures.length > 0) {
      console.log(`[PromptTestRunner] Failures: ${failures.length}`);
      for (const f of failures) {
        console.log(`  FAIL [${f.suiteName}] ${f.testName}: ${f.errors.join('; ')}`);
      }
    }
    if (regressionDetected) {
      console.log(`[PromptTestRunner] REGRESSION DETECTED: score dropped from ${previousScore}%`);
    }

    return {
      timestamp: new Date().toISOString(),
      suitesRun: results.length,
      totalTests,
      totalPassed,
      totalFailed,
      aggregateScore,
      regressionDetected,
      failures,
      durationMs,
      previousScore,
    };
  }

  runEdgeCases(): TestRunReport {
    const edgeSuite = allTestSuites.find(s => s.id === 'prompt-assembly-edge-cases');
    if (!edgeSuite) {
      throw new Error('Edge case suite not found');
    }
    const start = Date.now();
    const result = this.tester.runSuite(edgeSuite);

    const failures: TestRunReport['failures'] = [];
    for (const detail of result.details) {
      if (!detail.passed) {
        failures.push({
          suiteName: result.suiteName,
          testName: detail.testName,
          errors: detail.errors,
        });
      }
    }

    return {
      timestamp: new Date().toISOString(),
      suitesRun: 1,
      totalTests: result.total,
      totalPassed: result.passed,
      totalFailed: result.failed,
      aggregateScore: result.score,
      regressionDetected: false,
      failures,
      durationMs: Date.now() - start,
      previousScore: null,
    };
  }

  runRegressionGate(): TestRunReport {
    const gateSuite = allTestSuites.find(s => s.id === 'prompt-regression-gate');
    if (!gateSuite) {
      throw new Error('Regression gate suite not found');
    }
    const start = Date.now();
    const result = this.tester.runSuite(gateSuite);

    const failures: TestRunReport['failures'] = [];
    for (const detail of result.details) {
      if (!detail.passed) {
        failures.push({
          suiteName: result.suiteName,
          testName: detail.testName,
          errors: detail.errors,
        });
      }
    }

    return {
      timestamp: new Date().toISOString(),
      suitesRun: 1,
      totalTests: result.total,
      totalPassed: result.passed,
      totalFailed: result.failed,
      aggregateScore: result.score,
      regressionDetected: false,
      failures,
      durationMs: Date.now() - start,
      previousScore: null,
    };
  }

  warmCache(): number {
    const contexts = [
      { agentId: 'ceo-ai', agentName: 'CEO AI', agentRole: 'Chief Executive Officer', agentDepartment: 'exec-ops', agentTier: 5, agentModel: 'gpt-4', agentAutonomy: 'full' },
      { agentId: 'cfo-ai', agentName: 'CFO AI', agentRole: 'Chief Financial Officer', agentDepartment: 'exec-ops', agentTier: 5, agentModel: 'gpt-4', agentAutonomy: 'full', actionType: 'financial-report' },
      { agentId: 'security-ai', agentName: 'Security AI', agentRole: 'Security Engineer', agentDepartment: 'sec-risk', agentTier: 4, agentModel: 'gpt-4', agentAutonomy: 'semi', actionType: 'security-scan' },
      { agentId: 'marketing-ai', agentName: 'Marketing AI', agentRole: 'Marketing Lead', agentDepartment: 'marketing', agentTier: 4, agentModel: 'gpt-4', agentAutonomy: 'full', actionType: 'ad-generate' },
      { agentId: 'customer-support-ai', agentName: 'Customer Support AI', agentRole: 'Support Agent', agentDepartment: 'sales', agentTier: 3, agentModel: 'gpt-4', agentAutonomy: 'semi', actionType: 'ticket-reply' },
    ];
    return promptEngine.warmCache(contexts);
  }

  resetAndClear(): void {
    promptStore.reset();
    promptCache.clear();
    console.log('[PromptTestRunner] Store reset, cache cleared');
  }
}

export const testRunner = new TestRunner();
