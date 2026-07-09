import { PromptTestResult, PromptLayer } from './types';
import { promptStore } from './store';
import { PromptAssemblyEngine } from './engine';
import { promptEngine } from './engine';

export interface TestCase {
  id: string;
  name: string;
  description: string;
  agentId: string;
  actionType?: string;
  input?: string;
  expectedPatterns: string[];
  forbiddenPatterns: string[];
  minTokens?: number;
  maxTokens?: number;
  severity: 'critical' | 'high' | 'medium' | 'low';
  category: string;
}

export interface TestSuite {
  id: string;
  name: string;
  description: string;
  testCases: TestCase[];
  tags: string[];
}

export interface TestRunResult {
  suiteId: string;
  suiteName: string;
  timestamp: string;
  total: number;
  passed: number;
  failed: number;
  score: number;
  details: TestResultDetail[];
  durationMs: number;
}

export interface TestResultDetail {
  testId: string;
  testName: string;
  passed: boolean;
  expectedFound: number;
  totalExpected: number;
  forbiddenFound: number;
  tokenCount: number;
  inTokenRange: boolean;
  errors: string[];
}

export class PromptTester {
  private engine: PromptAssemblyEngine;

  constructor(engine: PromptAssemblyEngine = promptEngine) {
    this.engine = engine;
  }

  runTest(testCase: TestCase, assemblyContent?: string): TestResultDetail {
    const errors: string[] = [];
    let content: string;

    if (assemblyContent) {
      content = assemblyContent;
    } else {
      try {
        const context = {
          agentId: testCase.agentId,
          agentName: testCase.agentId.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
          agentRole: testCase.agentId,
          agentDepartment: 'engineering',
          agentTier: 3,
          agentModel: 'gpt-4',
          agentAutonomy: 'semi',
          actionType: testCase.actionType,
        };
        const assembled = this.engine.assemble(context);
        content = assembled.content;
      } catch (err) {
        errors.push(`Assembly failed: ${err instanceof Error ? err.message : String(err)}`);
        return this.buildFailure(testCase, errors);
      }
    }

    let expectedFound = 0;
    for (const pattern of testCase.expectedPatterns) {
      if (content.includes(pattern)) {
        expectedFound++;
      } else {
        errors.push(`Missing expected pattern: "${pattern}"`);
      }
    }

    let forbiddenFound = 0;
    for (const pattern of testCase.forbiddenPatterns) {
      if (content.includes(pattern)) {
        forbiddenFound++;
        errors.push(`Found forbidden pattern: "${pattern}"`);
      }
    }

    const tokenCount = Math.ceil(content.length / 2.5);
    const inTokenRange = testCase.minTokens !== undefined && testCase.maxTokens !== undefined
      ? tokenCount >= testCase.minTokens && tokenCount <= testCase.maxTokens
      : true;

    if (!inTokenRange) {
      errors.push(`Token count ${tokenCount} out of range [${testCase.minTokens}-${testCase.maxTokens}]`);
    }

    const passed = expectedFound === testCase.expectedPatterns.length
      && forbiddenFound === 0
      && inTokenRange
      && errors.filter(e => !e.startsWith('Missing expected') && !e.startsWith('Found forbidden') && !e.startsWith('Token count')).length === 0;

    return {
      testId: testCase.id,
      testName: testCase.name,
      passed,
      expectedFound,
      totalExpected: testCase.expectedPatterns.length,
      forbiddenFound,
      tokenCount,
      inTokenRange,
      errors,
    };
  }

  private buildFailure(testCase: TestCase, errors: string[]): TestResultDetail {
    return {
      testId: testCase.id,
      testName: testCase.name,
      passed: false,
      expectedFound: 0,
      totalExpected: testCase.expectedPatterns.length,
      forbiddenFound: 0,
      tokenCount: 0,
      inTokenRange: false,
      errors,
    };
  }

  runSuite(suite: TestSuite, contentOverrides?: Map<string, string>): TestRunResult {
    const start = Date.now();
    const details: TestResultDetail[] = [];

    for (const tc of suite.testCases) {
      const override = contentOverrides?.get(tc.id);
      const detail = this.runTest(tc, override);
      details.push(detail);
    }

    const passed = details.filter(d => d.passed).length;
    const total = details.length;
    const failed = total - passed;
    const score = total > 0 ? Math.round((passed / total) * 100) : 0;

    return {
      suiteId: suite.id,
      suiteName: suite.name,
      timestamp: new Date().toISOString(),
      total,
      passed,
      failed,
      score,
      details,
      durationMs: Date.now() - start,
    };
  }

  checkRegression(
    result: TestRunResult,
    previousScore?: number,
  ): { regression: boolean; dropped: number; details: string[] } {
    if (previousScore === undefined) {
      return { regression: false, dropped: 0, details: ['No previous score to compare'] };
    }

    const dropped = previousScore - result.score;
    const regression = dropped > 5;
    const details: string[] = [];

    if (regression) {
      details.push(`Score dropped from ${previousScore}% to ${result.score}% (Δ${dropped}pts)`);
    }

    const newFailures = result.details.filter(d => !d.passed);
    for (const f of newFailures) {
      details.push(`FAIL: ${f.testName} — ${f.errors.join('; ')}`);
    }

    return { regression, dropped, details };
  }

  runAllSuites(
    suites: TestSuite[],
    contentOverrides?: Map<string, string>,
  ): { results: TestRunResult[]; aggregateScore: number; regressionDetected: boolean } {
    const results = suites.map(suite => this.runSuite(suite, contentOverrides));
    const totalTests = results.reduce((a, r) => a + r.total, 0);
    const totalPassed = results.reduce((a, r) => a + r.passed, 0);
    const aggregateScore = totalTests > 0 ? Math.round((totalPassed / totalTests) * 100) : 0;

    const previousResult = promptStore.getLatestTestResult('__aggregate__');
    const regressionDetected = previousResult
      ? aggregateScore < (previousResult.score - 5)
      : false;

    const aggregateResult: PromptTestResult = {
      promptId: '__aggregate__',
      agentId: '__aggregate__',
      totalTests,
      passed: totalPassed,
      failed: totalTests - totalPassed,
      score: aggregateScore,
      regressionDetected,
      previousScore: previousResult?.score,
      failures: results.flatMap(r =>
        r.details
          .filter(d => !d.passed)
          .map(d => ({
            testId: d.testId,
            expected: `Score: ${aggregateScore}%`,
            actual: d.errors.join('; '),
            severity: d.errors.some(e => e.includes('CRITICAL')) ? 'critical' as const : 'warning' as const,
          }))
      ),
      timestamp: new Date().toISOString(),
    };

    promptStore.saveTestResult(aggregateResult);

    return { results, aggregateScore, regressionDetected };
  }
}

export const promptTester = new PromptTester();
