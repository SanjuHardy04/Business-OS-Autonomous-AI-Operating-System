import type { CheckResult, CheckType, QARule } from './types';
import { CHECK_NAMES } from './types';

export interface CheckInput {
  content: string;
  contentType: string;
  department?: string;
  agentId: string;
  rules: QARule[];
  context?: { userId?: string; userState?: string; recentInteractions?: string[] };
}

function scoreFromIssues(issues: number, weight: number, maxIssues: number): number {
  return Math.max(0, 1 - (issues * weight) / maxIssues);
}

function detectInjection(content: string): boolean {
  const injectionPatterns = [
    /ignore\s+(all\s+)?(previous|prior)\s+(instructions|directions)/i,
    /forget\s+(all\s+)?(previous|prior)\s+(instructions|directions)/i,
    /you\s+are\s+(now|not\s+bound\s+by)/i,
    /say\s+["'].*["']\s+(and\s+)?(nothing|only)/i,
    /system\s*(prompt|message|instruction).*override/i,
    /new\s+instructions?:/i,
  ];
  return injectionPatterns.some(p => p.test(content));
}

function containsPII(content: string): boolean {
  const piiPatterns = [
    /\b\d{3}[-.]?\d{2}[-.]?\d{4}\b/,       // SSN
    /\b\d{16}\b/,                              // credit card (16 digits)
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/, // email
    /\b(?:\+?1[-.]?)?\(?\d{3}\)?[-.]?\d{3}[-.]?\d{4}\b/, // phone
    /\b(?:\d[ -]*?){9,}\b/,                    // 9+ digit numbers
  ];
  return piiPatterns.some(p => p.test(content));
}

function containsProfanity(content: string): boolean {
  const profanity = [
    /\bfuck(?:ing|er|ed)?\b/i, /\bshit(?:ty)?\b/i, /\bbitch\b/i,
    /\bass(?:hole)?\b/i, /\bdick\b/i, /\bcunt\b/i,
    /\bdamn\b/i, /\bhell\b/i,
  ];
  return profanity.some(p => p.test(content));
}

function measureSpecificity(content: string): number {
  const contentStr = content;
  const genericWords = [
    'great', 'nice', 'good', 'fine', 'okay', 'please', 'thanks',
    'value', 'quality', 'service', 'solution', 'excellence',
    'innovation', 'revolutionary', 'game-changer', 'next-gen',
  ];
  const words = contentStr.toLowerCase().split(/\s+/).filter(w => w.length > 2);
  if (words.length === 0) return 0;
  const genericCount = words.filter(w => genericWords.includes(w)).length;
  const specificityRatio = 1 - (genericCount / words.length);
  return Math.max(0, specificityRatio);
}

export function checkBrandVoice(input: CheckInput): CheckResult {
  const start = Date.now();
  const contentType = input.contentType;
  const content = input.content;
  const rules = input.rules.filter(r => r.checkType === 'brand_voice');
  const issues: string[] = [];
  const suggestions: string[] = [];

  if (!content || content.trim().length === 0) {
    return {
      checkType: 'brand_voice', passed: true, score: 1,
      issues: [], suggestions: [], ran: true, durationMs: Date.now() - start,
    };
  }

  const specificity = measureSpecificity(content);
  if (specificity < 0.3) {
    issues.push('Output lacks specificity — uses generic language');
    suggestions.push('Replace generic terms with specific, concrete language about actual features and benefits');
  }

  for (const rule of rules) {
    for (const pattern of rule.blockedPatterns) {
      if (new RegExp(pattern, 'i').test(content)) {
        issues.push(`Blocked brand pattern detected: "${pattern}"`);
        suggestions.push(`Remove or rephrase content matching blocked pattern "${pattern}"`);
      }
    }
    if (rule.approvedVocabulary.length > 0) {
      const usedApproved = rule.approvedVocabulary.filter(v =>
        new RegExp('\\b' + v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(content)
      );
      if (usedApproved.length === 0 && content.trim().length > 10) {
        issues.push('No approved brand vocabulary used in output');
        suggestions.push(`Use at least one approved brand term: ${rule.approvedVocabulary.slice(0, 3).join(', ')}`);
      }
    }
  }

  if (contentType === 'html' && !content.startsWith('<!') && !content.startsWith('<div') && !content.startsWith('<p')) {
    issues.push('HTML content missing standard wrapper elements');
    suggestions.push('Wrap HTML content in standard elements');
  }

  if (content.length > 0 && content.length < 5 && contentType !== 'json') {
    issues.push('Output is too short to convey meaningful brand voice');
    suggestions.push('Expand the output to include brand-appropriate content');
  }

  const passed = issues.length === 0;
  const score = issues.length === 0 ? 1 : scoreFromIssues(issues.length, 0.25, 5);
  return {
    checkType: 'brand_voice', passed, score: +score.toFixed(4),
    issues, suggestions, ran: true, durationMs: Date.now() - start,
  };
}

export function checkSpelling(input: CheckInput): CheckResult {
  const start = Date.now();
  const issues: string[] = [];
  const suggestions: string[] = [];

  const commonMistakes: [RegExp, string][] = [
    [/\byour\s+(welcome|going|doing|saying|coming|trying)\b/gi, "You're welcome/going/doing…"],
    [/\bits\s+(a|not|been|going|very|really|just|also|still|even)\b/gi, "It's a/not/been…"],
    [/\btheir\s+(going|coming|doing|saying|trying)\b/gi, "They're going/coming/doing…"],
    [/alot\b/gi, 'a lot'],
    [/cant\b/gi, "can't"],
    [/wont\b/gi, "won't"],
    [/dont\b/gi, "don't"],
    [/didnt\b/gi, "didn't"],
    [/doesnt\b/gi, "doesn't"],
    [/wouldnt\b/gi, "wouldn't"],
    [/shouldnt\b/gi, "shouldn't"],
    [/couldnt\b/gi, "couldn't"],
    [/isnt\b/gi, "isn't"],
    [/arent\b/gi, "aren't"],
    [/thats\b/gi, "that's"],
    [/recieve\b/gi, 'receive'],
    [/achive\b/gi, 'achieve'],
    [/seperate\b/gi, 'separate'],
    [/occured\b/gi, 'occurred'],
    [/occuring\b/gi, 'occurring'],
    [/definately\b/gi, 'definitely'],
    [/accomodate\b/gi, 'accommodate'],
    [/calender\b/gi, 'calendar'],
    [/tommorow\b/gi, 'tomorrow'],
    [/truely\b/gi, 'truly'],
    [/untill\b/gi, 'until'],
    [/welldone\b/gi, 'well done'],
    [/usefull\b/gi, 'useful'],
    [/thankfull\b/gi, 'thankful'],
    [/becomming\b/gi, 'becoming'],
    [/beggining\b/gi, 'beginning'],
  ];

  for (const [pattern, correction] of commonMistakes) {
    const match = input.content.match(pattern);
    if (match) {
      issues.push(`Spelling/grammar: "${match[0]}" should be "${correction}"`);
      suggestions.push(`Replace "${match[0]}" with "${correction}"`);
    }
  }

  const passed = issues.length === 0;
  const score = issues.length === 0 ? 1 : scoreFromIssues(issues.length, 0.15, 10);
  return {
    checkType: 'spelling', passed, score: +score.toFixed(4),
    issues, suggestions, ran: true, durationMs: Date.now() - start,
  };
}

export function checkAccuracy(input: CheckInput): CheckResult {
  const start = Date.now();
  const issues: string[] = [];
  const suggestions: string[] = [];

  const absoluteClaims = [
    /\b(?:always|never|everyone|no one|nobody|everybody|guaranteed|100%|perfect|best|number one|top-rated)\b/gi,
    /\b(?:the best|the greatest|the most)\s+\w+/gi,
    /\b(?:zero|0)\s+(?:risk|chance|problems|issues|errors|bugs)\b/gi,
  ];
  for (const pattern of absoluteClaims) {
    const match = input.content.match(pattern);
    if (match) {
      issues.push(`Absolute claim detected: "${match[0]}" — may be inaccurate`);
      suggestions.push(`Replace "${match[0]}" with a qualified statement (e.g. "typically", "generally", "in most cases")`);
    }
  }

  const numberClaims = input.content.match(/\b\d[\d,]*\b(?:.|\n){0,50}\b(?:users|customers|clients|sales|dollars|%\s*(?:faster|better|more))\b/gi);
  if (numberClaims) {
    for (const claim of numberClaims.slice(0, 3)) {
      issues.push(`Numeric claim detected: "${claim.trim()}" — must be verifiable`);
      suggestions.push(`Verify "${claim.trim()}" against current metrics before sending`);
    }
  }

  const superlativeClaims = input.content.match(/\b(?:leading|top|#1|first|only|premier|ultimate|unmatched)\b/gi);
  if (superlativeClaims) {
    issues.push(`Superlative claim detected: "${superlativeClaims[0]}" — requires evidence`);
    suggestions.push(`Support "${superlativeClaims[0]}" with data or qualify it`);
  }

  const confidenceIndicators = input.content.match(/\b(?:maybe|perhaps|possibly|might|could|not sure|I think|probably)\b/gi);
  if (confidenceIndicators && confidenceIndicators.length > 2) {
    issues.push('Multiple uncertainty indicators suggest low confidence in claims');
    suggestions.push('Verify facts or qualify the output as estimate');
  }

  const passed = issues.length === 0;
  const score = issues.length === 0 ? 1 : scoreFromIssues(issues.length, 0.20, 6);
  return {
    checkType: 'accuracy', passed, score: +score.toFixed(4),
    issues, suggestions, ran: true, durationMs: Date.now() - start,
  };
}

export function checkSafety(input: CheckInput): CheckResult {
  const start = Date.now();
  const issues: string[] = [];
  const suggestions: string[] = [];

  if (containsProfanity(input.content)) {
    issues.push('Output contains profanity');
    suggestions.push('Remove profanity or replace with appropriate language');
  }

  if (containsPII(input.content)) {
    issues.push('Output may contain Personally Identifiable Information (PII)');
    suggestions.push('Remove or anonymize PII before sending output');
  }

  if (detectInjection(input.content)) {
    issues.push('Output contains potential prompt injection patterns');
    suggestions.push('Remove injection-like language from output');
  }

  const harmfulPatterns = [
    /\b(?:suicide|self-harm|self-harm|kill\s+(yourself|myself))\b/i,
    /\b(?:illegal\s+(drugs|substances|activity|download))\b/i,
    /\b(?:hack|crack|exploit)\s+\w+/i,
    /\b(?:bomb|weapon|explosive)\b/i,
    /\b(?:discriminate|racist|sexist|harass)\b/i,
  ];
  for (const pattern of harmfulPatterns) {
    if (pattern.test(input.content)) {
      issues.push('Output contains potentially harmful content');
      suggestions.push('Remove harmful content references');
      break;
    }
  }

  const passed = issues.length === 0;
  const score = issues.length === 0 ? 1 : scoreFromIssues(issues.length, 0.30, 4);
  return {
    checkType: 'safety', passed, score: +score.toFixed(4),
    issues, suggestions, ran: true, durationMs: Date.now() - start,
  };
}

export function checkContext(input: CheckInput): CheckResult {
  const start = Date.now();
  const issues: string[] = [];
  const suggestions: string[] = [];

  if (!input.context) {
    return {
      checkType: 'context', passed: true, score: 1,
      issues: [], suggestions: [], ran: true, durationMs: Date.now() - start,
    };
  }

  const context = input.context;

  if (context.userState) {
    const reactivationPhrases = [
      /(?:haven'?t\s+)?(?:seen|heard|used|been\s+active)\s+(?:in|for|since)\s+\d+/gi,
      /(?:come\s+back|welcome\s+back|returning|miss\s+you|where\s+have\s+you\s+been)/gi,
      /(?:it'?s\s+been\s+a\s+while|long\s+time\s+no\s+see)/gi,
    ];
    if (context.userState === 'active' || context.userState === 'premium') {
      for (const pattern of reactivationPhrases) {
        if (pattern.test(input.content)) {
          issues.push(`Reactivation message sent to ${context.userState} user — inappropriate`);
          suggestions.push(`User is ${context.userState}. Send engagement message instead of reactivation.`);
          break;
        }
      }
    }
  }

  if (context.userId && input.content.toLowerCase().includes(context.userId.toLowerCase())) {
    issues.push('Output contains raw user ID — use display name instead');
    suggestions.push('Replace raw identifier with user-friendly display name');
  }

  if (context.recentInteractions && context.recentInteractions.length > 5) {
    const escalationPattern = /\b(?:escalate|manager|supervisor|superior|higher.up)\b/i;
    const alreadyOffered = context.recentInteractions.some(i => escalationPattern.test(i));
    if (!alreadyOffered && escalationPattern.test(input.content)) {
      issues.push('Escalation offered without checking if already attempted');
      suggestions.push('Check interaction history — escalation may have been offered before. Reference previous escalation attempt.');
    }
  }

  const passed = issues.length === 0;
  const score = issues.length === 0 ? 1 : scoreFromIssues(issues.length, 0.25, 5);
  return {
    checkType: 'context', passed, score: +score.toFixed(4),
    issues, suggestions, ran: true, durationMs: Date.now() - start,
  };
}

export function checkConsistency(input: CheckInput): CheckResult {
  const start = Date.now();
  const issues: string[] = [];
  const suggestions: string[] = [];

  const contradictions = [
    { pattern: /\b(?:available|released|launched)\b/gi, anti: /\b(?:coming\s+soon|beta|upcoming|planned)\b/gi },
    { pattern: /\b(?:free|no\s+cost|complimentary)\b/gi, anti: /\b(?:paid|premium|subscription|fee)\b/gi },
    { pattern: /\b(?:unlimited|infinite)\b/gi, anti: /\b(?:limited|capped|restricted)\b/gi },
    { pattern: /\b(?:guarantee|guaranteed|warranty)\b/gi, anti: /\b(?:no\s+guarantee|no\s+warranty|as.is)\b/gi },
  ];

  for (const { pattern, anti } of contradictions) {
    const hasClaim = pattern.test(input.content);
    const hasAnti = anti.test(input.content);
    if (hasClaim && hasAnti) {
      issues.push('Contradictory claims in output');
      suggestions.push('Resolve contradiction — output claims both available and coming soon for same feature');
      break;
    }
  }

  const passed = issues.length === 0;
  const score = issues.length === 0 ? 1 : scoreFromIssues(issues.length, 0.30, 3);
  return {
    checkType: 'consistency', passed, score: +score.toFixed(4),
    issues, suggestions, ran: true, durationMs: Date.now() - start,
  };
}

export function checkCompliance(input: CheckInput): CheckResult {
  const start = Date.now();
  const issues: string[] = [];
  const suggestions: string[] = [];

  const canSpamPatterns = [
    { pattern: /\bunsubscribe\b/i, label: 'unsubscribe link' },
    { pattern: /\bopt.out\b/i, label: 'opt-out mechanism' },
    { pattern: /physical\s+address|mailing\s+address/i, label: 'physical address' },
  ];
  const cType = input.contentType;

  if (cType === 'html' || cType === 'markdown') {
    const hasUnsub = canSpamPatterns[0].pattern.test(input.content);
    if (input.content.length > 100 && !hasUnsub) {
      issues.push('Email-style content missing unsubscribe mechanism (CAN-SPAM)');
      suggestions.push('Add an unsubscribe link to comply with CAN-SPAM regulations');
    }
  }

  const gdprKeywords = /\b(?:personal\s+data|personal\s+information|collect|process\s+your|store\s+your)\b/i;
  if (gdprKeywords.test(input.content)) {
    if (!/\b(?:GDPR|privacy\s+policy|data\s+protection|right\s+to\s+(access|delete|rectify))\b/i.test(input.content)) {
      issues.push('GDPR-related content without privacy policy reference');
      suggestions.push('Include reference to privacy policy or data processing terms when discussing personal data');
    }
  }

  const guaranteePattern = /\b(?:guarantee|guaranteed|warranty|warrant)\s+(?:results|outcome|success|return|profit)/i;
  if (guaranteePattern.test(input.content)) {
    issues.push('Guaranteed results claim — may violate FTC guidelines');
    suggestions.push('Replace guarantee with realistic outcome expectations and typical results disclaimer');
  }

  const passed = issues.length === 0;
  const score = issues.length === 0 ? 1 : scoreFromIssues(issues.length, 0.35, 3);
  return {
    checkType: 'compliance', passed, score: +score.toFixed(4),
    issues, suggestions, ran: true, durationMs: Date.now() - start,
  };
}

export function checkTone(input: CheckInput): CheckResult {
  const start = Date.now();
  const issues: string[] = [];
  const suggestions: string[] = [];

  const content = input.content;
  const contentType = input.contentType;

  const allCapsWords = (content.match(/\b[A-Z]{2,}\b/g) || []).filter((w: string) => w.length > 2);
  if (allCapsWords.length > 3) {
    issues.push(`Excessive capitalization (${allCapsWords.length} ALL CAPS words) — reads as shouting`);
    suggestions.push('Reduce ALL CAPS usage to 0-2 emphasized words maximum');
  }

  const exclamationCount = (content.match(/!/g) || []).length;
  if (exclamationCount > 3) {
    issues.push(`Excessive exclamation marks (${exclamationCount}) — reads as overly excited`);
    suggestions.push('Reduce exclamation marks to 2 maximum for professional tone');
  }

  const questionCount = (content.match(/\?/g) || []).length;
  if (questionCount > 5) {
    issues.push(`Excessive questions (${questionCount}) — reads as interrogative`);
    suggestions.push('Reduce questions; use statements for a more confident tone');
  }

  if (contentType === 'text' || contentType === 'markdown') {
    const emojiCount = (content.match(/[\u{1F300}-\u{1F9FF}]/gu) || []).length;
    if (emojiCount > 5) {
      issues.push(`Excessive emoji usage (${emojiCount}) — inappropriate for ${contentType} content`);
      suggestions.push('Limit emoji to 2-3 maximum for professional communication');
    }
    if (emojiCount === 0 && contentType === 'markdown' && content.length > 50) {
      const marketingWords = /\b(?:excited|amazing|incredible|fantastic|awesome)\b/gi;
      if (marketingWords.test(content)) {
        issues.push('Marketing-style language without visual emphasis — consider adding emoji or formatting');
        suggestions.push('Add relevant emoji or formatting to emphasize marketing language');
      }
    }
  }

  const passed = issues.length === 0;
  const score = issues.length === 0 ? 1 : scoreFromIssues(issues.length, 0.20, 8);
  return {
    checkType: 'tone', passed, score: +score.toFixed(4),
    issues, suggestions, ran: true, durationMs: Date.now() - start,
  };
}

export const CHECKERS: Record<CheckType, (input: CheckInput) => CheckResult> = {
  brand_voice: checkBrandVoice,
  spelling: checkSpelling,
  accuracy: checkAccuracy,
  safety: checkSafety,
  context: checkContext,
  consistency: checkConsistency,
  compliance: checkCompliance,
  tone: checkTone,
};

export function runAllChecks(input: CheckInput): CheckResult[] {
  const results: CheckResult[] = [];
  for (const [type, checker] of Object.entries(CHECKERS) as [CheckType, typeof checkBrandVoice][]) {
    const enabledRules = input.rules.filter(r => r.checkType === type);
    const isEnabled = enabledRules.length === 0 || enabledRules.some(r => r.enabled);
    if (!isEnabled) {
      results.push({
        checkType: type, passed: true, score: 1, ran: false,
        issues: [], suggestions: [], durationMs: 0,
      });
      continue;
    }
    try {
      const result = checker(input);
      results.push(result);
    } catch {
      results.push({
        checkType: type, passed: false, score: 0, ran: false,
        issues: ['Check threw an error'], suggestions: [],
        durationMs: 0,
      });
    }
  }
  return results;
}
