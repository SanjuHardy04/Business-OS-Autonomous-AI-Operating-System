export enum UnicodeErrorType {
  NullByte = 'null_byte',
  ReplacementChar = 'replacement_char',
  Zalgo = 'zalgo',
  ControlChar = 'control_char',
  MalformedUtf8 = 'malformed_utf8',
  IncompleteEscape = 'incomplete_escape',
}

export interface UnicodeError {
  type: UnicodeErrorType;
  position: number;
  context: string;
}

export interface AutoFixResult {
  success: boolean;
  fixed?: string;
  fixes: string[];
}

export interface RecoveryResult {
  fixed: boolean;
  correctedText?: string;
  correctivePrompt?: string;
  appliedAutoFix: boolean;
  attempts: number;
}

export interface UnicodeRecoveryOptions {
  maxCorrectiveRetries?: number;
  replacementCharThreshold?: number;
  zalgoMaxCombining?: number;
}

const DEFAULT_OPTIONS: Required<UnicodeRecoveryOptions> = {
  maxCorrectiveRetries: 3,
  replacementCharThreshold: 3,
  zalgoMaxCombining: 5,
};

const REPLACEMENT_CHAR = '\uFFFD';
const COMBINING_MARKS_RE = /[\u0300-\u036F\u0483-\u0489\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED\u0711\u0730-\u074A\u07A6-\u07B0\u0900-\u0902\u093A-\u093C\u0941-\u0948\u094D\u0951-\u0957\u0962\u0963\u0981\u09BC\u09C1-\u09C4\u09CD\u09E2\u09E3\u0A01\u0A02\u0A3C\u0A41\u0A42\u0A47\u0A48\u0A4B-\u0A4D\u0A70\u0A71\u0A81\u0A82\u0ABC\u0AC1-\u0AC5\u0AC7\u0AC8\u0ACD\u0AE2\u0AE3\u0B01\u0B3C\u0B3F\u0B41-\u0B43\u0B4D\u0B56\u0B82\u0BC0\u0BCD\u0C3E-\u0C40\u0C46-\u0C48\u0C4A-\u0C4D\u0C55\u0C56\u0CBC\u0CBF\u0CC6\u0CCC\u0CCD\u0CE2\u0CE3\u0D41-\u0D43\u0D4D\u0DCA\u0DD2-\u0DD4\u0DD6\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\u0EB1\u0EB4-\u0EB9\u0EBB\u0EBC\u0EC8-\u0ECD\u0F18\u0F19\u0F35\u0F37\u0F39\u0F71-\u0F7E\u0F80-\u0F84\u0F86\u0F87\u0F90-\u0F97\u0F99-\u0FBC\u0FC6\u102B-\u102E\u1032-\u1037\u1039\u103A\u103D\u103E\u1058\u1059\u105E-\u1060\u1071-\u1074\u1082\u1085\u1086\u108D\u109D\u135F\u1712-\u1714\u1732-\u1734\u1752\u1753\u1772\u1773\u17B7-\u17BD\u17C6\u17C9-\u17D3\u17DD\u180B-\u180D\u18A9\u1920-\u1922\u1927\u1928\u1932\u1939-\u193B\u1A17\u1A18\u1B00-\u1B03\u1B34\u1B36-\u1B3A\u1B3C\u1B42\u1B6B-\u1B73\u1DC0-\u1DFF\u200B-\u200F\u2028-\u202F\u205F-\u206F\u20D0-\u20EF\u2CEF-\u2CF1\u2D7F\u2DE0-\u2DFF\uA66F-\uA672\uA67C\uA67D\uA802\uA806\uA80B\uA825\uA826\uA8C4\uA8E0-\uA8F1\uA926-\uA92D\uA947-\uA951\uAA29-\uAA2E\uAA31\uAA32\uAA35\uAA36\uAA43\uAA4C\uAAB0\uAAB2-\uAAB4\uAAB7\uAAB8\uAABE\uAABF\uAAC1\uABE5\uABE8\uABED\uFB1E\uFE00-\uFE0F\uFE20-\uFE26]|\u0300[\u20D0-\u20EF]|[\uD800-\uDBFF][\uDC00-\uDFFF]/;
const CONTROL_CHARS_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F]/g;
const INCOMPLETE_ESCAPE_RE = /\\u[0-9a-fA-F]{0,3}(?![0-9a-fA-F])/g;

function getContextAround(text: string, pos: number, radius = 10): string {
  const start = Math.max(0, pos - radius);
  const end = Math.min(text.length, pos + radius);
  let ctx = text.slice(start, end);
  if (start > 0) ctx = '...' + ctx;
  if (end < text.length) ctx = ctx + '...';
  return ctx;
}

export function detectUnicodeErrors(text: string): UnicodeError[] {
  if (!text) return [];
  const errors: UnicodeError[] = [];

  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\x00') {
      errors.push({ type: UnicodeErrorType.NullByte, position: i, context: getContextAround(text, i) });
    }
  }

  const repCount = (text.match(/\uFFFD/g) || []).length;
  if (repCount >= DEFAULT_OPTIONS.replacementCharThreshold) {
    const firstPos = text.indexOf(REPLACEMENT_CHAR);
    errors.push({ type: UnicodeErrorType.ReplacementChar, position: firstPos, context: getContextAround(text, firstPos) });
  }

  let match: RegExpExecArray | null;
  const escapeRe = new RegExp(INCOMPLETE_ESCAPE_RE.source, 'g');
  while ((match = escapeRe.exec(text)) !== null) {
    if (match[0].length < 6) {
      errors.push({ type: UnicodeErrorType.IncompleteEscape, position: match.index, context: getContextAround(text, match.index) });
    }
  }

  let controlMatch: RegExpExecArray | null;
  const controlRe = new RegExp(CONTROL_CHARS_RE.source, 'g');
  while ((controlMatch = controlRe.exec(text)) !== null) {
    errors.push({ type: UnicodeErrorType.ControlChar, position: controlMatch.index, context: getContextAround(text, controlMatch.index) });
  }

  const zalgoPositions = detectZalgo(text);
  for (const pos of zalgoPositions) {
    errors.push({ type: UnicodeErrorType.Zalgo, position: pos, context: getContextAround(text, pos) });
  }

  const utf8Pos = detectMalformedUtf8(text);
  if (utf8Pos !== -1) {
    errors.push({ type: UnicodeErrorType.MalformedUtf8, position: utf8Pos, context: getContextAround(text, utf8Pos) });
  }

  return errors;
}

function detectZalgo(text: string): number[] {
  const positions: number[] = [];
  let combiningCount = 0;
  let lastBasePos = -1;

  for (let i = 0; i < text.length; i++) {
    if (COMBINING_MARKS_RE.test(text[i])) {
      combiningCount++;
      if (combiningCount > DEFAULT_OPTIONS.zalgoMaxCombining && lastBasePos !== -1) {
        if (positions.length === 0 || positions[positions.length - 1] !== lastBasePos) {
          positions.push(lastBasePos);
        }
      }
    } else {
      combiningCount = 0;
      lastBasePos = i;
    }
  }

  return positions;
}

function detectMalformedUtf8(text: string): number {
  try {
    const encoder = new TextEncoder();
    const bytes = encoder.encode(text);
    const decoder = new TextDecoder('utf-8', { fatal: true });
    decoder.decode(bytes);
    return -1;
  } catch {
    return 0;
  }
}

export function autoFixUnicode(text: string): AutoFixResult {
  const fixes: string[] = [];
  let cleaned = text;

  if (!cleaned) {
    return { success: true, fixed: '', fixes: [] };
  }

  const errors = detectUnicodeErrors(cleaned);
  if (errors.length === 0) {
    return { success: true, fixed: cleaned, fixes: ['already clean'] };
  }

  const prev1 = cleaned;
  cleaned = stripNullBytes(cleaned);
  if (cleaned !== prev1) fixes.push('stripped null bytes');

  const prev2 = cleaned;
  cleaned = stripControlChars(cleaned);
  if (cleaned !== prev2) fixes.push('stripped control characters');

  const prev3 = cleaned;
  cleaned = fixZalgo(cleaned);
  if (cleaned !== prev3) fixes.push('fixed zalgo / excessive combining marks');

  const prev4 = cleaned;
  cleaned = fixIncompleteEscapes(cleaned);
  if (cleaned !== prev4) fixes.push('fixed incomplete escape sequences');

  const prev5 = cleaned;
  cleaned = stripReplacementChars(cleaned);
  if (cleaned !== prev5) fixes.push('stripped replacement characters');

  const prev6 = cleaned;
  cleaned = reencodeClean(cleaned);
  if (cleaned !== prev6) fixes.push('re-encoded to clean UTF-8');

  const remaining = detectUnicodeErrors(cleaned);
  if (remaining.length === 0) {
    return { success: true, fixed: cleaned, fixes };
  }

  return { success: false, fixes };
}

function stripNullBytes(s: string): string {
  return s.replace(/\x00/g, '');
}

function stripControlChars(s: string): string {
  return s.replace(CONTROL_CHARS_RE, '');
}

function stripReplacementChars(s: string): string {
  return s.replace(/\uFFFD/g, '');
}

function fixZalgo(s: string): string {
  let result = '';
  let combiningCount = 0;

  for (let i = 0; i < s.length; i++) {
    if (COMBINING_MARKS_RE.test(s[i])) {
      combiningCount++;
      if (combiningCount <= DEFAULT_OPTIONS.zalgoMaxCombining) {
        result += s[i];
      }
    } else {
      combiningCount = 0;
      result += s[i];
    }
  }

  return result;
}

function fixIncompleteEscapes(s: string): string {
  return s.replace(INCOMPLETE_ESCAPE_RE, (match) => {
    if (match.length >= 6) return match;
    const prefix = match.slice(0, 2);
    const hexPart = match.slice(2);
    const padded = hexPart.padEnd(4, '0');
    return prefix + padded;
  });
}

function reencodeClean(s: string): string {
  try {
    const encoder = new TextEncoder();
    const bytes = encoder.encode(s);
    const decoder = new TextDecoder('utf-8', { fatal: true });
    return decoder.decode(bytes);
  } catch {
    return s;
  }
}

export function normalizeUnicode(text: string): string {
  return text.normalize('NFC');
}

export async function recoverUnicode(
  text: string,
  options?: UnicodeRecoveryOptions,
): Promise<RecoveryResult> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const errors = detectUnicodeErrors(text);

  if (errors.length === 0) {
    return { fixed: true, correctedText: text, appliedAutoFix: false, attempts: 0 };
  }

  const fixResult = autoFixUnicode(text);
  if (fixResult.success && fixResult.fixed !== undefined) {
    return {
      fixed: true,
      correctedText: fixResult.fixed,
      appliedAutoFix: true,
      attempts: 0,
    };
  }

  const attempts = Math.min(1, opts.maxCorrectiveRetries);
  const remaining = detectUnicodeErrors(text);
  const errorSummary = remaining.map(e => `${e.type} at ${e.position}`).join(', ');

  const correctivePrompt = [
    'The text you provided has Unicode/encoding errors that could not be auto-fixed.',
    `Unicode errors detected: ${errorSummary}`,
    'Please respond again with clean, valid UTF-8 text. No null bytes, control characters, replacement characters, or malformed sequences.',
    attempts >= opts.maxCorrectiveRetries
      ? '\nThis is your LAST attempt. Respond with clean text only.'
      : `\nAttempt ${attempts} of ${opts.maxCorrectiveRetries}.`,
  ].join('\n');

  return {
    fixed: false,
    correctivePrompt,
    appliedAutoFix: true,
    attempts,
  };
}
