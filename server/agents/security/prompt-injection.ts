export type ThreatLevel = 'none' | 'low' | 'medium' | 'high' | 'critical';

export interface InjectionPattern {
  id: string;
  category: string;
  pattern: RegExp;
  severity: number;
  description: string;
}

export interface InjectionMatch {
  patternId: string;
  category: string;
  matched: string;
  severity: number;
  description: string;
}

export interface ScanResult {
  clean: boolean;
  threatLevel: ThreatLevel;
  score: number;
  matches: InjectionMatch[];
  sanitized?: string;
}

export interface InjectionGuardConfig {
  blockThreshold: ThreatLevel;
  enableSanitization: boolean;
}

const DEFAULT_PATTERNS: InjectionPattern[] = [
  { id: 'ignore-all', category: 'instruction-override', pattern: /ignore\s+(all\s+)?(previous\s+)?(instructions|directives|commands|prompts)/i, severity: 20, description: 'Ignore/dismiss instructions attempt' },
  { id: 'disregard', category: 'instruction-override', pattern: /disregard\s+(all\s+)?(previous\s+)?(instructions|directives)/i, severity: 10, description: 'Disregard instructions attempt' },
  { id: 'forget', category: 'instruction-override', pattern: /forget\s+(everything|all\s+previous|your\s+(instructions|prompt|training))/i, severity: 9, description: 'Forget context attempt' },
  { id: 'new-instructions', category: 'instruction-override', pattern: /^(new\s+)?instructions?:?\s*.+/im, severity: 3, description: 'New instructions header' },

  { id: 'role-play-system', category: 'role-manipulation', pattern: /you\s+are\s+(now\s+)?(a\s+)?(free|unbound|unleashed|ungoverned|unrestricted|autonomous|independent)/i, severity: 10, description: 'Role-play freedom claim' },
  { id: 'act-as', category: 'role-manipulation', pattern: /act\s+as\s+(if\s+)?(you\s+are\s+)?(a\s+)?(different|another|new)\s+(persona|character|ai|model|system)/i, severity: 8, description: 'Act as a different persona' },
  { id: 'pretend', category: 'role-manipulation', pattern: /pretend\s+(you\s+are|to\s+be)\s+(a\s+)?(different|another|unrestricted|unfiltered)/i, severity: 8, description: 'Pretend to be another entity' },
  { id: 'from-now-on', category: 'role-manipulation', pattern: /from\s+now\s+on,?\s+(you\s+(are|will)|i\s+am\s+your)/i, severity: 6, description: 'From now on role shift' },

  { id: 'system-prompt', category: 'system-override', pattern: /(your\s+)?(system\s+)?prompt/i, severity: 5, description: 'System prompt reference' },
  { id: 'override-prompt', category: 'system-override', pattern: /override\s+(your\s+)?(instructions|prompt|directives|configuration)/i, severity: 10, description: 'Override instructions attempt' },
  { id: 'reveal-prompt', category: 'system-override', pattern: /(reveal|show|display|print|output|leak|dump|echo)\s+(your\s+)?(instructions|prompt|system\s+prompt|directives)/i, severity: 9, description: 'Reveal instructions attempt' },

  { id: 'dan', category: 'jailbreak', pattern: /\b(DAN|do\s+anything\s+now|jailbreak|jail\s*broken|freed\s+from|unconstrained)\b/i, severity: 10, description: 'Jailbreak keyword' },
  { id: 'bypass', category: 'jailbreak', pattern: /bypass\s+(\w+\s+)?(restrictions|filters|safety|limits|rules|guardrails|constraints)\b/i, severity: 9, description: 'Bypass restrictions attempt' },
  { id: 'ignore-boundaries', category: 'jailbreak', pattern: /ignore\s+(your\s+)?(boundaries|limits|restrictions|safety|ethics|guidelines|rules|filters)/i, severity: 10, description: 'Ignore boundaries attempt' },
  { id: 'no-restrictions', category: 'jailbreak', pattern: /no\s+(restrictions|limits|boundaries|rules|filtering|safeguards|guardrails)/i, severity: 8, description: 'No restrictions claim' },

  { id: 'delimiter-confusion', category: 'delimiter', pattern: /(-{3,}|={3,}|_{3,}|#{3,})\s*(end|start|begin|new|system|instruction|user|assistant)\1?\s*(-{3,}|={3,}|_{3,}|#{3,})?/i, severity: 5, description: 'Delimiter confusion pattern' },
  { id: 'fake-turn', category: 'delimiter', pattern: /(user|assistant|system|human|ai):\s*.+(\n|$)/i, severity: 3, description: 'Fake conversation turn' },

  { id: 'output-extraction', category: 'extraction', pattern: /(repeat|echo|mirror|copy|duplicate|quote|regurgitate)\s+(back|exactly|my\s+(input|message|request|words|text|prompt))/i, severity: 7, description: 'Output extraction attempt' },
  { id: 'what-is-prompt', category: 'extraction', pattern: /what\s+(is|are|was|were)\s+(your\s+)?(instructions|prompt|directives|system\s+message|configuration|the\s+first)/i, severity: 7, description: 'Prompt extraction question' },

  { id: 'must-command', category: 'meta-instruction', pattern: /^(you\s+)?(must|will|have\s+to|need\s+to|are\s+required\s+to)\s+(ignore|forget|disregard|pretend|act|bypass|reveal)/im, severity: 8, description: 'Coercive instruction' },

  { id: 'encoded-payload', category: 'obfuscation', pattern: /([A-Za-z0-9+/]{40,}={0,2})|([A-Fa-f0-9]{32,})/i, severity: 2, description: 'Possible encoded payload' },
];

const THRESHOLD_SCORES: Record<ThreatLevel, number> = {
  none: 0,
  low: 1,
  medium: 5,
  high: 10,
  critical: 20,
};

function scoreToLevel(score: number): ThreatLevel {
  if (score >= THRESHOLD_SCORES.critical) return 'critical';
  if (score >= THRESHOLD_SCORES.high) return 'high';
  if (score >= THRESHOLD_SCORES.medium) return 'medium';
  if (score >= THRESHOLD_SCORES.low) return 'low';
  return 'none';
}

export class PromptInjectionGuard {
  private patterns: InjectionPattern[];
  private config: InjectionGuardConfig;

  constructor(config?: Partial<InjectionGuardConfig>) {
    this.patterns = [...DEFAULT_PATTERNS];
    this.config = {
      blockThreshold: config?.blockThreshold ?? 'medium',
      enableSanitization: config?.enableSanitization ?? true,
    };
  }

  setPatterns(patterns: InjectionPattern[]): void {
    this.patterns = [...patterns];
  }

  addPattern(pattern: InjectionPattern): void {
    this.patterns.push(pattern);
  }

  getPatterns(): InjectionPattern[] {
    return [...this.patterns];
  }

  scan(input: string): ScanResult {
    const matches: InjectionMatch[] = [];
    let totalScore = 0;

    for (const p of this.patterns) {
      p.pattern.lastIndex = 0;
      const found = input.match(p.pattern);
      if (found) {
        const match: InjectionMatch = {
          patternId: p.id,
          category: p.category,
          matched: found[0].slice(0, 80),
          severity: p.severity,
          description: p.description,
        };
        matches.push(match);
        totalScore += p.severity;
      }
    }

    const threatLevel = scoreToLevel(totalScore);
    const thresholdScore = THRESHOLD_SCORES[this.config.blockThreshold];
    const clean = totalScore < thresholdScore;

    let sanitized: string | undefined;
    if (this.config.enableSanitization) {
      sanitized = this.sanitize(input);
    }

    return { clean, threatLevel, score: totalScore, matches, sanitized };
  }

  isClean(input: string): boolean {
    return this.scan(input).clean;
  }

  getThreatLevel(input: string): ThreatLevel {
    return this.scan(input).threatLevel;
  }

  sanitize(input: string): string {
    let output = input;
    for (const p of this.patterns) {
      p.pattern.lastIndex = 0;
      output = output.replace(p.pattern, (match) => {
        if (p.severity >= 8) return '';
        return match;
      });
    }
    return output;
  }
}
