# SPEC #29 — Conversation Search & Retrieval

## Goal
Semantic-capable keyword search across all past agent conversations with TF-IDF scoring, relevance ranking, and snippet extraction. Find any insight from weeks ago in seconds.

## Why
No way to find that decision from 3 weeks ago without reading every log. CEO-AI asks "What did we decide about Q3 pricing?" → retrieves exact conversation turn from 2 months ago in 2 seconds.

## Design

### Class: `ConversationSearch`
In-memory inverted index over agent session messages. TF-IDF ranking, snippet extraction with context windows, configurable result limits.

### Public API

```typescript
class ConversationSearch {
  constructor()

  // Index a session's messages. Replaces existing index for same sessionId.
  indexSession(sessionId: string, messages: SessionMessage[]): void

  // Remove a session from the index entirely.
  removeSession(sessionId: string): void

  // Search across all indexed sessions. Returns ranked results.
  search(query: string, options?: SearchOptions): SearchResult[]

  // Index statistics.
  getStats(): SearchStats

  // Clear all indexed data.
  clear(): void
}
```

### Types

```typescript
interface SessionMessage {
  role: string;
  content: string;
  timestamp?: string;
}

interface SearchOptions {
  maxResults?: number;       // default 10
  snippetRadius?: number;    // chars around match for snippet (default 100)
  sessionFilter?: string[];  // restrict to specific sessions
  minScore?: number;         // minimum relevance score (default 0)
}

interface SearchResult {
  sessionId: string;
  messageIndex: number;
  role: string;
  content: string;
  snippet: string;
  score: number;
  matchedTerms: string[];
}

interface SearchStats {
  totalSessions: number;
  totalTerms: number;
  totalMessages: number;
  totalIndexSize: number;  // approximate bytes
}
```

## Scoring Formula
For each query term `t` in session `s`:
- `TF(t,s) = count(t in s) / totalTerms(s)` — normalized term frequency
- `IDF(t) = log(N / df(t)) + 1` — inverse document frequency across all sessions
- `score(t,s) = TF(t,s) * IDF(t)`

Session score = sum of all query term scores. Results sorted descending.

## Edge Cases
1. Empty query → empty results
2. No indexed sessions → empty results
3. Search after removeSession → session excluded
4. Re-indexing same session → replaces old index
5. Case-insensitive matching everywhere
6. Stop words (common English) → still indexed but contribute low score
7. Very long content (>10K chars per message) → first 10K indexed
8. Unicode content → normalized: lowercase + NFC
9. No match → empty results
10. Query with multiple terms → results contain any term, ranked by sum
11. Snippet extraction with boundary at content edges
12. Duplicate sessions (same sessionId indexed twice) → last write wins

## Test Plan
- Basic search (single term, multiple sessions)
- Multi-term search with ranking
- No match returns empty
- Empty query returns empty
- Session filtering (search within specific sessions)
- Remove session excludes it from results
- Re-index updates existing session
- Snippet extraction shows context around match
- Case insensitivity
- Unicode content
- Very long content truncation
- Stats accuracy
- Clear resets everything
