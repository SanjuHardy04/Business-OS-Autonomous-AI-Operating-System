import { describe, it, expect } from 'bun:test';
import { TaskComplexityRouter, analyzeComplexity } from '../complexity-router';

describe('analyzeComplexity', () => {
  it('detects simple prompt', () => {
    const f = analyzeComplexity('What is the weather today?');
    expect(f.promptLength).toBeGreaterThan(0);
    expect(f.hasCodeBlock).toBe(false);
    expect(f.hasReasoningKeywords).toBe(false);
    expect(f.hasMultiStepInstruction).toBe(false);
  });

  it('detects code block', () => {
    const f = analyzeComplexity('Write a function:\n```\nfunction hello() {}\n```');
    expect(f.hasCodeBlock).toBe(true);
  });

  it('detects structured output', () => {
    const f = analyzeComplexity('Return the result as JSON');
    expect(f.hasStructuredOutput).toBe(true);
  });

  it('detects multi-step instructions', () => {
    const f = analyzeComplexity('First, parse the file. Then, extract the data. Finally, save it.');
    expect(f.hasMultiStepInstruction).toBe(true);
  });

  it('detects reasoning keywords', () => {
    const f = analyzeComplexity('Analyze the data and compare the results');
    expect(f.hasReasoningKeywords).toBe(true);
  });

  it('detects math equations', () => {
    const f = analyzeComplexity('Calculate the integral of x^2');
    expect(f.hasMathEquations).toBe(true);
  });

  it('detects data analysis', () => {
    const f = analyzeComplexity('Run regression on this dataset');
    expect(f.hasDataAnalysis).toBe(true);
  });

  it('detects system design', () => {
    const f = analyzeComplexity('Design a scalable microservice architecture');
    expect(f.hasSystemDesign).toBe(true);
  });

  it('detects critical decision', () => {
    const f = analyzeComplexity('This is a compliance emergency requiring immediate audit');
    expect(f.hasCriticalDecision).toBe(true);
  });
});

describe('TaskComplexityRouter', () => {
  describe('classify', () => {
    it('classifies simple question as simple', () => {
      const router = new TaskComplexityRouter();
      const r = router.classify('What is 2+2?');
      expect(r.level).toBe('simple');
      expect(r.model).toBe('claude-haiku');
      expect(r.score).toBeLessThanOrEqual(20);
      expect(r.factors).toBeDefined();
      expect(r.breakdown.length).toBeGreaterThanOrEqual(0);
    });

    it('classifies analysis prompt as medium', () => {
      const router = new TaskComplexityRouter();
      const r = router.classify('Analyze the quarterly revenue data and compare trends across regions. Provide a detailed breakdown of performance metrics.');
      expect(r.level).toBe('medium');
      expect(r.model).toBe('claude-sonnet');
      expect(r.score).toBeGreaterThan(0);
    });

    it('classifies complex system design as complex', () => {
      const router = new TaskComplexityRouter();
      const prompt = 'Design a scalable distributed microservice architecture for an e-commerce platform. '
        + 'Analyze the tradeoffs between event-driven and request-driven approaches. '
        + 'Include data flow diagrams, API contracts, and deployment strategy. '
        + 'Evaluate the critical decisions around database sharding and caching.';
      const r = router.classify(prompt);
      expect(r.level).toBe('complex');
      expect(r.model).toBe('claude-opus');
    });

    it('classifies complex multi-step code generation', () => {
      const router = new TaskComplexityRouter();
      const prompt = 'First, write a Python script to parse the CSV file. Then, analyze the data for outliers. '
        + 'Finally, generate a JSON report with the results. Use proper error handling. '
        + '```\nimport csv\n```';
      const r = router.classify(prompt);
      expect(r.level).toBe('complex');
      expect(r.model).toBe('claude-opus');
    });
  });

  describe('getModelForPrompt / getComplexityLevel', () => {
    const router = new TaskComplexityRouter();

    it('getModelForPrompt returns correct model', () => {
      expect(router.getModelForPrompt('Hi')).toBe('claude-haiku');
      expect(router.getModelForPrompt('Analyze this data and compare trends')).toBe('claude-sonnet');
    });

    it('getComplexityLevel returns correct level', () => {
      expect(router.getComplexityLevel('Hi')).toBe('simple');
      expect(router.getComplexityLevel('Analyze this data and compare')).toBe('medium');
    });
  });

  describe('custom routes', () => {
    it('setRoutes overrides model mapping', () => {
      const router = new TaskComplexityRouter([
        { level: 'simple', model: 'gpt-4o-mini', maxScore: 10 },
        { level: 'medium', model: 'gpt-4o', maxScore: 30 },
        { level: 'complex', model: 'claude-opus', maxScore: Infinity },
      ]);
      expect(router.classify('Hi').model).toBe('gpt-4o-mini');
      expect(router.classify('Analyze the data and compare the results').model).toBe('gpt-4o');
    });

    it('getRoutes returns current routes', () => {
      const router = new TaskComplexityRouter();
      expect(router.getRoutes()).toHaveLength(3);
    });
  });

  describe('edge cases', () => {
    const router = new TaskComplexityRouter();

    it('handles empty string', () => {
      const r = router.classify('');
      expect(r.level).toBe('simple');
      expect(r.score).toBe(0);
    });

    it('handles very long prompt', () => {
      const r = router.classify('hello '.repeat(500));
      expect(r.level).toBe('medium');
    });

    it('handles unicode text', () => {
      const r = router.classify('¿Cuál es el clima?');
      expect(r.level).toBe('simple');
    });

    it('handles prompt with code block only', () => {
      const r = router.classify('```\nconst x = 1;\n```');
      expect(r.level).toBe('simple');
      expect(r.score).toBeGreaterThan(0);
    });
  });
});
