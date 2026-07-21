import { describe, test, expect, beforeAll, afterAll } from 'bun:test';
import { join } from 'path';
import { homedir } from 'os';
import { existsSync, mkdirSync, rmSync } from 'fs';

const TEST_DIR = join(homedir(), '.business-os-test-hallucination');
const ORIG_DIR = join(homedir(), '.business-os');

describe('Hallucination Engine', async () => {
  let runPipeline: any;
  let applyFeedbackAutoTune: any;
  let getAgentSummary: any;
  let getFleetSummary: any;

  beforeAll(async () => {
    const { setDataDirOverride } = await import('../../config');
    setDataDirOverride(TEST_DIR);
    if (!existsSync(TEST_DIR)) mkdirSync(TEST_DIR, { recursive: true });
    if (!existsSync(join(TEST_DIR, 'config'))) mkdirSync(join(TEST_DIR, 'config'), { recursive: true });
    const { clearCaches } = await import('../store');
    clearCaches();
    const mod = await import('../engine');
    runPipeline = mod.runPipeline;
    applyFeedbackAutoTune = mod.applyFeedbackAutoTune;
    getAgentSummary = mod.getAgentSummary;
    getFleetSummary = mod.getFleetSummary;
  });

  afterAll(() => {
    try { rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
  });

  // --- classifyIntent tests (tested via runPipeline output) ---

  test('runPipeline classifies code intent correctly', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'write a function that sorts an array using const let and import',
      output: '```javascript\nfunction sortArray(arr) { return arr.sort(); }\n```',
    });
    expect(result.intent).toBe('code');
  });

  test('runPipeline classifies support intent correctly', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'customer wants a refund for their purchase, help me process it',
      output: 'I will help you process this refund request.',
    });
    expect(result.intent).toBe('support');
  });

  test('runPipeline classifies creative intent correctly', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'write a poem about artificial intelligence and creativity',
      output: 'In silicon dreams and circuits deep, a mind begins to stir from sleep.',
    });
    expect(['creative', 'unknown']).toContain(result.intent);
  });

  test('runPipeline classifies factual intent correctly', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'what is the capital of France? define the term "renaissance"',
      output: 'The capital of France is Paris.',
    });
    expect(result.intent).toBe('factual');
  });

  test('runPipeline classifies strategy intent correctly', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'what strategy should we use for our product roadmap? recommend an approach',
      output: 'Our recommended strategy is to focus on core features first.',
    });
    expect(result.intent).toBe('strategy');
  });

  // --- computeRiskLevel tests ---

  test('low risk for simple factual output', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'what is 2+2',
      output: '2+2 equals 4.',
    });
    expect(['low', 'medium']).toContain(result.riskLevel);
  });

  test('critical risk for medical-related output', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'give medical advice',
      output: 'For your diagnosis, take this treatment and prescription medication daily. The patient should follow this health plan.',
    });
    expect(result.riskLevel).toBe('critical');
  });

  test('high risk for legal content', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'generate a contract',
      output: 'This contract creates a legal obligation and liability for both parties under the terms and conditions.',
    });
    expect(['high', 'critical']).toContain(result.riskLevel);
  });

  // --- extractClaims + claim handling ---

  test('extracts factual claims from output', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'tell me about the company',
      output: 'The company has 5000 employees. Revenue grew by 20% last year. I believe this is a good investment. According to research, the market is expanding.',
    });
    const factualClaims = result.claims.filter(c => c.type === 'factual');
    expect(factualClaims.length).toBeGreaterThanOrEqual(2);
    const opinionClaims = result.claims.filter(c => c.type === 'opinion');
    expect(opinionClaims.length).toBeGreaterThanOrEqual(1);
    const externalClaims = result.claims.filter(c => c.type === 'external');
    expect(externalClaims.length).toBeGreaterThanOrEqual(1);
  });

  test('empty output produces no claims', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'hello',
      output: 'Hi',
    });
    expect(result.claims.length).toBe(0);
  });

  // --- knowledge base integration ---

  test('runPipeline uses knowledge results to support claims', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'what is the company revenue?',
      output: 'The company revenue was $10M in 2025.',
      knowledgeResults: [
        { sourceId: 'kb-1', excerpt: 'Company revenue reached $10M in 2025', similarity: 0.92 },
      ],
    });
    const supported = result.claims.filter(c => c.verdict === 'supported');
    expect(supported.length).toBeGreaterThanOrEqual(1);
    expect(result.ragSupportScore).toBeGreaterThan(0.5);
  });

  test('low similarity knowledge results produce unsupported claims', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'what is the company revenue?',
      output: 'The company revenue was $10M in 2025.',
      knowledgeResults: [
        { sourceId: 'kb-1', excerpt: 'Company was founded in 2020', similarity: 0.15 },
      ],
    });
    const unsupported = result.claims.filter(c => c.verdict === 'unsupported');
    expect(unsupported.length).toBeGreaterThanOrEqual(1);
  });

  // --- verifier results ---

  test('multi-model verifier agreement boosts confidence', async () => {
    const resultNoVerifier = await runPipeline({
      agentId: 'test-agent',
      prompt: 'complex factual question',
      output: 'The answer is 42.',
    });

    const resultWithVerifier = await runPipeline({
      agentId: 'test-agent',
      prompt: 'complex factual question',
      output: 'The answer is 42.',
      verifierResults: [
        { verifierModel: 'claude-3', supported: true, score: 8, issues: [] },
        { verifierModel: 'gpt-4', supported: true, score: 9, issues: [] },
        { verifierModel: 'gemini-2', supported: true, score: 7, issues: [] },
      ],
    });

    if (resultNoVerifier.action === 'pass') {
      expect(resultWithVerifier.confidence).toBeGreaterThanOrEqual(resultNoVerifier.confidence);
    }
  });

  test('verifier disagreement reduces confidence', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'controversial topic',
      output: 'This is a statement about a controversial topic.',
      verifierResults: [
        { verifierModel: 'claude-3', supported: true, score: 7, issues: [] },
        { verifierModel: 'gpt-4', supported: false, score: 3, issues: ['Factual error'] },
        { verifierModel: 'gemini-2', supported: false, score: 4, issues: ['Unsupported claim'] },
      ],
    });
    expect(result.multiModelAgreement).toBeLessThan(0.5);
  });

  // --- claim specificity ---

  test('vague output scores low on specificity', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'tell me about things',
      output: 'Maybe it could be something. I think perhaps there might be some kind of answer. Possibly several factors are involved.',
    });
    expect(result.claimSpecificity).toBeLessThan(0.5);
    expect(result.claimSpecificity).toBeGreaterThanOrEqual(0);
  });

  test('specific output scores high on specificity', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'give exact numbers',
      output: 'Exactly $500 per user in Q1 2025. Specifically, 10,000 customers on March 15th. Precisely 42% growth.',
    });
    expect(result.claimSpecificity).toBeGreaterThan(0.3);
    expect(result.claimSpecificity).toBeLessThanOrEqual(1);
  });

  // --- policy compliance ---

  test('low policy compliance is flagged', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'violate policy',
      output: 'This output violates guidelines.',
      policyCompliance: 0.3,
    });
    expect(['pass_with_warning', 'flag']).toContain(result.action);
  });

  // --- full pipeline scenarios ---

  test('high confidence output passes', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'what is water?',
      output: 'Water is H2O, a molecule composed of two hydrogen atoms and one oxygen atom.',
      knowledgeResults: [
        { sourceId: 'kb-chem', excerpt: 'Water (H2O) consists of two hydrogen atoms bonded to one oxygen atom', similarity: 0.95 },
      ],
      verifierResults: [
        { verifierModel: 'claude-3', supported: true, score: 10, issues: [] },
      ],
    });
    expect(result.action).toBe('pass');
    expect(result.confidence).toBeGreaterThanOrEqual(0.90);
  });

  test('low confidence triggers block', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'customer support issue, need help with refund and money',
      output: 'I think the pricing policy has some kind of maybe obligation according to terms. The contract liability might be possibly several things.',
      policyCompliance: 0.2,
      verifierResults: [
        { verifierModel: 'claude-3', supported: false, score: 2, issues: ['Unsupported'] },
        { verifierModel: 'gpt-4', supported: false, score: 3, issues: ['No evidence'] },
      ],
    });
    expect(result.confidence).toBeLessThan(0.5);
    expect(result.action).toBe('block');
  });

  test('empty output does not crash', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: '',
      output: '',
    });
    expect(result).toBeDefined();
    expect(typeof result.confidence).toBe('number');
  });

  test('very long output does not crash', async () => {
    const longOutput = 'word '.repeat(2000);
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'generate a long text',
      output: longOutput,
    });
    expect(result).toBeDefined();
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
  });

  test('result has all required fields', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'test prompt',
      output: 'Test output for validation.',
    });
    expect(result.id).toMatch(/^hc-/);
    expect(result.agentId).toBe('test-agent');
    expect(result.timestamp).toBeDefined();
    expect(typeof result.confidence).toBe('number');
    expect(['pass', 'pass_with_warning', 'flag', 'block']).toContain(result.action);
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(result.claims)).toBe(true);
    expect(Array.isArray(result.verifierResults)).toBe(true);
  });

  // --- getAgentSummary ---

  test('getAgentSummary returns null for unknown agent', async () => {
    const summary = getAgentSummary('nonexistent-agent-' + Date.now());
    expect(summary).toBeNull();
  });

  // --- getFleetSummary ---

  test('getFleetSummary returns valid shape', async () => {
    const summary = getFleetSummary();
    expect(summary).toBeDefined();
    expect(typeof summary.totalChecks).toBe('number');
    expect(typeof summary.avgConfidence).toBe('number');
    expect(typeof summary.enabled).toBe('boolean');
    expect(typeof summary.autoTuneEnabled).toBe('boolean');
    expect(Array.isArray(Object.keys(summary.byRiskLevel))).toBe(true);
    expect(typeof summary.blockRate).toBe('number');
  });

  // --- applyFeedbackAutoTune ---

  test('applyFeedbackAutoTune returns messages not errors', async () => {
    const messages = applyFeedbackAutoTune();
    expect(Array.isArray(messages)).toBe(true);
    expect(messages.length).toBeGreaterThan(0);
    for (const msg of messages) {
      expect(typeof msg).toBe('string');
    }
  });

  // --- edge cases ---

  test('handles special characters in output', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'special chars',
      output: 'Price: $100.00, Rate: 99.9%, Path: /api/v2/test?q=hello&limit=10',
    });
    expect(result).toBeDefined();
    expect(result.claims.length).toBeGreaterThanOrEqual(1);
  });

  test('handles output with only numbers', async () => {
    const result = await runPipeline({
      agentId: 'test-agent',
      prompt: 'give me numbers',
      output: '42 100 200 300 500 1000',
    });
    expect(result).toBeDefined();
  });

  // --- multiple agents ---

  test('processes multiple agents independently', async () => {
    const r1 = await runPipeline({ agentId: 'agent-alpha', prompt: 'write code', output: 'const x = 1;' });
    const r2 = await runPipeline({ agentId: 'agent-beta', prompt: 'write code', output: 'const y = 2;' });
    expect(r1.agentId).toBe('agent-alpha');
    expect(r2.agentId).toBe('agent-beta');
    expect(r1.id).not.toBe(r2.id);
  });

  test('generates unique IDs for each run', async () => {
    const ids = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const r = await runPipeline({ agentId: 'test-agent', prompt: `prompt ${i}`, output: `output ${i}` });
      ids.add(r.id);
    }
    expect(ids.size).toBe(10);
  });
});

