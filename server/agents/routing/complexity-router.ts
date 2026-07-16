export type ComplexityLevel = 'simple' | 'medium' | 'complex';

export interface ComplexityFactors {
  promptLength: number;
  hasCodeBlock: boolean;
  hasStructuredOutput: boolean;
  hasMultiStepInstruction: boolean;
  hasReasoningKeywords: boolean;
  hasMathEquations: boolean;
  hasDataAnalysis: boolean;
  hasCreativeGeneration: boolean;
  hasSystemDesign: boolean;
  hasExternalDataSource: boolean;
  hasCriticalDecision: boolean;
  estimatedTools: number;
}

export interface ComplexityResult {
  level: ComplexityLevel;
  score: number;
  model: string;
  factors: ComplexityFactors;
  breakdown: { factor: string; contribution: number }[];
}

export interface ModelRoute {
  level: ComplexityLevel;
  model: string;
  maxScore: number;
}

const DEFAULT_ROUTES: ModelRoute[] = [
  { level: 'simple', model: 'claude-haiku', maxScore: 10 },
  { level: 'medium', model: 'claude-sonnet', maxScore: 30 },
  { level: 'complex', model: 'claude-opus', maxScore: Infinity },
];

const REASONING_KEYWORDS = [
  'analyze', 'compare', 'contrast', 'evaluate', 'synthesize', 'deduce',
  'infer', 'reason', 'justify', 'explain why', 'prove', 'derive',
  'optimize', 'strategize', 'comprehensive', 'in-depth',
];

export function analyzeComplexity(prompt: string): ComplexityFactors {
  const lower = prompt.toLowerCase();
  return {
    promptLength: prompt.length,
    hasCodeBlock: /```[\s\S]*```/.test(prompt) || /<[a-z]+>[\s\S]*<\/[a-z]+>/.test(prompt),
    hasStructuredOutput: /\b(json|yaml|xml|csv|table|markdown|html|schema)\b/i.test(prompt),
    hasMultiStepInstruction: /(first.{10,}(then|next|after|finally).{10,})|(\d+\.\s+.{10,}\n\d+\.\s+.{10,})/is.test(prompt),
    hasReasoningKeywords: REASONING_KEYWORDS.some(k => lower.includes(k)),
    hasMathEquations: /\b(equation|formula|calculate|compute|solve|integral|derivative|sum|∑|∫|π|√)\b/i.test(prompt),
    hasDataAnalysis: /\b(data|statistics|regression|correlation|trend|forecast|analyze|dataset|distribution)\b/i.test(prompt),
    hasCreativeGeneration: /\b(creative|write.{0,20}(story|poem|essay|article|blog)|generate.{0,20}(content|text)|compose)\b/i.test(prompt),
    hasSystemDesign: /\b(architecture|design.{0,20}(system|platform|infrastructure|service)|scalab|microservice|distributed)\b/i.test(prompt),
    hasExternalDataSource: /\b(database|api|query|fetch|webhook|integration|scrape|endpoint)\b/i.test(prompt),
    hasCriticalDecision: /\b(decision|approve|escalate|critical|urgent|crisis|emergency|compliance|regulatory|legal|audit)\b/i.test(prompt),
    estimatedTools: (prompt.match(/\btool[s]?\b/gi) || []).length,
  };
}

function computeScore(factors: ComplexityFactors): { score: number; breakdown: { factor: string; contribution: number }[] } {
  const breakdown: { factor: string; contribution: number }[] = [];
  let score = 0;

  const lengthScore = Math.min(Math.floor(factors.promptLength / 100), 15);
  if (lengthScore > 0) {
    score += lengthScore;
    breakdown.push({ factor: 'prompt-length', contribution: lengthScore });
  }

  if (factors.hasCodeBlock) { score += 8; breakdown.push({ factor: 'code-block', contribution: 8 }); }
  if (factors.hasStructuredOutput) { score += 5; breakdown.push({ factor: 'structured-output', contribution: 5 }); }
  if (factors.hasMultiStepInstruction) { score += 10; breakdown.push({ factor: 'multi-step', contribution: 10 }); }
  if (factors.hasReasoningKeywords) { score += 8; breakdown.push({ factor: 'reasoning-keywords', contribution: 8 }); }
  if (factors.hasMathEquations) { score += 10; breakdown.push({ factor: 'math-equations', contribution: 10 }); }
  if (factors.hasDataAnalysis) { score += 7; breakdown.push({ factor: 'data-analysis', contribution: 7 }); }
  if (factors.hasCreativeGeneration) { score += 5; breakdown.push({ factor: 'creative-generation', contribution: 5 }); }
  if (factors.hasSystemDesign) { score += 12; breakdown.push({ factor: 'system-design', contribution: 12 }); }
  if (factors.hasExternalDataSource) { score += 6; breakdown.push({ factor: 'external-data-source', contribution: 6 }); }
  if (factors.hasCriticalDecision) { score += 12; breakdown.push({ factor: 'critical-decision', contribution: 12 }); }

  const toolScore = Math.min(factors.estimatedTools * 3, 9);
  if (toolScore > 0) {
    score += toolScore;
    breakdown.push({ factor: 'estimated-tools', contribution: toolScore });
  }

  return { score, breakdown };
}

function scoreToLevel(score: number, routes: ModelRoute[]): ComplexityLevel {
  if (score <= routes[0].maxScore) return 'simple';
  if (score <= routes[1].maxScore) return 'medium';
  return 'complex';
}

export class TaskComplexityRouter {
  private routes: ModelRoute[];

  constructor(routes?: ModelRoute[]) {
    this.routes = routes ? [...routes] : [...DEFAULT_ROUTES];
  }

  setRoutes(routes: ModelRoute[]): void {
    this.routes = [...routes];
  }

  getRoutes(): ModelRoute[] {
    return [...this.routes];
  }

  classify(prompt: string): ComplexityResult {
    const factors = analyzeComplexity(prompt);
    const { score, breakdown } = computeScore(factors);
    const level = scoreToLevel(score, this.routes);
    const route = this.routes.find(r => r.level === level);
    return { level, score, model: route?.model ?? 'claude-sonnet', factors, breakdown };
  }

  getModelForPrompt(prompt: string): string {
    return this.classify(prompt).model;
  }

  getComplexityLevel(prompt: string): ComplexityLevel {
    return this.classify(prompt).level;
  }
}
