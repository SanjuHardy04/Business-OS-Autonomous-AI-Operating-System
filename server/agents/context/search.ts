export interface SessionMessage {
  role: string;
  content: string;
  timestamp?: string;
}

export interface SearchOptions {
  maxResults?: number;
  snippetRadius?: number;
  sessionFilter?: string[];
  minScore?: number;
}

export interface SearchResult {
  sessionId: string;
  messageIndex: number;
  role: string;
  content: string;
  snippet: string;
  score: number;
  matchedTerms: string[];
}

export interface SearchStats {
  totalSessions: number;
  totalTerms: number;
  totalMessages: number;
  totalIndexSize: number;
}

interface TermEntry {
  sessionId: string;
  messageIndex: number;
  count: number;
}

interface SessionData {
  messages: { role: string; content: string; timestamp?: string }[];
}

const MAX_CONTENT_LENGTH = 10_000;
const DEFAULT_MAX_RESULTS = 10;
const DEFAULT_SNIPPET_RADIUS = 100;

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'be',
  'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will',
  'would', 'could', 'should', 'may', 'might', 'shall', 'can', 'not',
  'no', 'nor', 'so', 'if', 'then', 'than', 'that', 'this', 'these',
  'those', 'it', 'its', 'we', 'you', 'they', 'them', 'their', 'our',
  'my', 'your', 'his', 'her', 'its', 'what', 'which', 'who', 'whom',
  'when', 'where', 'why', 'how', 'all', 'each', 'every', 'both',
  'few', 'more', 'most', 'some', 'any', 'about', 'into', 'over',
  'after', 'before', 'between', 'under', 'above', 'up', 'down',
]);

function normalize(text: string): string {
  return text.normalize('NFC').toLowerCase();
}

function tokenize(text: string): string[] {
  return text
    .replace(/[^a-z0-9\u00C0-\u024F\u0400-\u04FF\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]+/gi, ' ')
    .split(/\s+/)
    .filter(t => t.length > 0);
}

function extractSnippet(
  content: string,
  term: string,
  radius: number,
): string {
  const lower = content.toLowerCase();
  const idx = lower.indexOf(term.toLowerCase());
  if (idx === -1) return content.slice(0, radius * 2);

  const start = Math.max(0, idx - radius);
  const end = Math.min(content.length, idx + term.length + radius);
  let snippet = content.slice(start, end);

  if (start > 0) snippet = '...' + snippet;
  if (end < content.length) snippet = snippet + '...';

  return snippet;
}

export class ConversationSearch {
  private sessions: Map<string, SessionData> = new Map();
  private index: Map<string, TermEntry[]> = new Map();

  indexSession(sessionId: string, messages: SessionMessage[]): void {
    this.sessions.set(sessionId, { messages });

    const oldEntries = this.index;
    const newIndex = new Map<string, TermEntry[]>();

    for (const [term, entries] of oldEntries) {
      const filtered = entries.filter(e => e.sessionId !== sessionId);
      if (filtered.length > 0) newIndex.set(term, filtered);
    }

    for (let mi = 0; mi < messages.length; mi++) {
      const msg = messages[mi];
      const content = msg.content.slice(0, MAX_CONTENT_LENGTH);
      const tokens = tokenize(normalize(content));
      const termCounts = new Map<string, number>();

      for (const token of tokens) {
        termCounts.set(token, (termCounts.get(token) || 0) + 1);
      }

      for (const [term, count] of termCounts) {
        const existing = newIndex.get(term) || [];
        existing.push({ sessionId, messageIndex: mi, count });
        newIndex.set(term, existing);
      }
    }

    this.index = newIndex;
  }

  removeSession(sessionId: string): void {
    this.sessions.delete(sessionId);

    const newIndex = new Map<string, TermEntry[]>();
    for (const [term, entries] of this.index) {
      const filtered = entries.filter(e => e.sessionId !== sessionId);
      if (filtered.length > 0) newIndex.set(term, filtered);
    }
    this.index = newIndex;
  }

  search(query: string, options?: SearchOptions): SearchResult[] {
    if (!query || query.trim().length === 0) return [];

    const opts = {
      maxResults: options?.maxResults ?? DEFAULT_MAX_RESULTS,
      snippetRadius: options?.snippetRadius ?? DEFAULT_SNIPPET_RADIUS,
      sessionFilter: options?.sessionFilter,
      minScore: options?.minScore ?? 0,
    };

    const queryTerms = tokenize(normalize(query));
    if (queryTerms.length === 0) return [];

    const uniqueTerms = [...new Set(queryTerms)];
    const N = this.sessions.size;
    if (N === 0) return [];

    const results = new Map<string, SearchResult>();

    for (const term of uniqueTerms) {
      const entries = this.index.get(term);
      if (!entries) continue;

      const df = entries.length;
      const idf = Math.log(N / df) + 1;

      for (const entry of entries) {
        if (opts.sessionFilter && !opts.sessionFilter.includes(entry.sessionId)) continue;

        const session = this.sessions.get(entry.sessionId);
        if (!session) continue;

        const msg = session.messages[entry.messageIndex];
        if (!msg) continue;

        const content = msg.content.slice(0, MAX_CONTENT_LENGTH);
        const totalTerms = tokenize(normalize(content)).length;
        const tf = totalTerms > 0 ? entry.count / totalTerms : 0;
        const score = tf * idf;

        const key = `${entry.sessionId}:${entry.messageIndex}`;
        const existing = results.get(key);

        if (existing) {
          existing.score += score;
          if (!existing.matchedTerms.includes(term)) {
            existing.matchedTerms.push(term);
          }
        } else {
          const snippet = extractSnippet(content, term, opts.snippetRadius);
          results.set(key, {
            sessionId: entry.sessionId,
            messageIndex: entry.messageIndex,
            role: msg.role,
            content: msg.content,
            snippet,
            score,
            matchedTerms: [term],
          });
        }
      }
    }

    let sorted = Array.from(results.values())
      .sort((a, b) => b.score - a.score);

    if (opts.minScore > 0) {
      sorted = sorted.filter(r => r.score >= opts.minScore);
    }

    return sorted.slice(0, opts.maxResults);
  }

  getStats(): SearchStats {
    let totalMessages = 0;
    let totalIndexSize = 0;

    for (const [, session] of this.sessions) {
      totalMessages += session.messages.length;
    }

    for (const [term, entries] of this.index) {
      totalIndexSize += term.length * 2 + entries.length * 40;
    }

    return {
      totalSessions: this.sessions.size,
      totalTerms: this.index.size,
      totalMessages,
      totalIndexSize,
    };
  }

  clear(): void {
    this.sessions.clear();
    this.index.clear();
  }
}
