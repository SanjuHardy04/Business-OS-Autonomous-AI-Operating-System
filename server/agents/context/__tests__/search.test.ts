import { describe, test, expect } from 'bun:test';
import { ConversationSearch } from '../search';

const session1 = [
  { role: 'user', content: 'What is the budget for Q3 marketing?' },
  { role: 'assistant', content: 'The Q3 marketing budget is $50,000 allocated across social media, content, and events.' },
  { role: 'user', content: 'How much for social media?' },
  { role: 'assistant', content: 'Social media gets $20,000 of the Q3 budget.' },
];

const session2 = [
  { role: 'user', content: 'What did we decide about pricing for Q3?' },
  { role: 'assistant', content: 'We decided on tiered pricing: Basic $10, Pro $25, Enterprise $100 per month.' },
];

const session3 = [
  { role: 'user', content: 'Bonjour, comment allez-vous?' },
  { role: 'assistant', content: 'Je vais bien, merci. Comment puis-je vous aider?' },
];

describe('ConversationSearch', () => {
  describe('search', () => {
    test('finds single term across sessions', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      cs.indexSession('s2', session2);
      const results = cs.search('Q3');
      expect(results.length).toBeGreaterThan(0);
      expect(results.some(r => r.sessionId === 's1')).toBe(true);
      expect(results.some(r => r.sessionId === 's2')).toBe(true);
    });

    test('ranks multi-term results correctly', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      cs.indexSession('s2', session2);
      const results = cs.search('Q3 marketing budget');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].sessionId).toBe('s1');
    });

    test('returns empty for no match', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      const results = cs.search('xyznonexistent');
      expect(results).toHaveLength(0);
    });

    test('returns empty for empty query', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      expect(cs.search('')).toHaveLength(0);
    });

    test('returns empty for whitespace-only query', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      expect(cs.search('   ')).toHaveLength(0);
    });
  });

  describe('session filtering', () => {
    test('filters by specific sessions', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      cs.indexSession('s2', session2);
      const results = cs.search('pricing', { sessionFilter: ['s1'] });
      expect(results).toHaveLength(0);
    });

    test('sessionFilter returns results from allowed sessions', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      cs.indexSession('s2', session2);
      const results = cs.search('pricing', { sessionFilter: ['s2'] });
      expect(results.length).toBeGreaterThan(0);
      expect(results.every(r => r.sessionId === 's2')).toBe(true);
    });
  });

  describe('removeSession', () => {
    test('excludes removed session from results', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      cs.indexSession('s2', session2);
      cs.removeSession('s2');
      const results = cs.search('pricing');
      expect(results).toHaveLength(0);
    });

    test('still finds results from remaining sessions', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      cs.indexSession('s2', session2);
      cs.removeSession('s2');
      const results = cs.search('budget');
      expect(results.length).toBeGreaterThan(0);
      expect(results.every(r => r.sessionId === 's1')).toBe(true);
    });
  });

  describe('re-indexing', () => {
    test('replaces old index for same session', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      cs.indexSession('s1', [
        { role: 'user', content: 'New content about something else' },
      ]);
      const results = cs.search('budget');
      expect(results).toHaveLength(0);
    });
  });

  describe('snippet extraction', () => {
    test('snippet contains context around matched term', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      const results = cs.search('budget', { snippetRadius: 20 });
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].snippet.toLowerCase()).toContain('budget');
    });

    test('custom snippet radius', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      const narrow = cs.search('budget', { snippetRadius: 10 });
      const wide = cs.search('budget', { snippetRadius: 50 });
      expect(narrow[0].snippet.length).toBeLessThanOrEqual(wide[0].snippet.length + 4);
    });
  });

  describe('case insensitivity', () => {
    test('matches regardless of case', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      const lower = cs.search('budget');
      const upper = cs.search('BUDGET');
      const mixed = cs.search('Budget');
      expect(lower).toHaveLength(upper.length);
      expect(lower).toHaveLength(mixed.length);
    });
  });

  describe('unicode', () => {
    test('searches unicode content', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s3', session3);
      const results = cs.search('bonjour');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].matchedTerms).toContain('bonjour');
    });
  });

  describe('result metadata', () => {
    test('includes role, messageIndex, and matchedTerms', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      const results = cs.search('Q3 marketing');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0]).toHaveProperty('role');
      expect(results[0]).toHaveProperty('messageIndex');
      expect(results[0]).toHaveProperty('matchedTerms');
      expect(results[0].matchedTerms.length).toBeGreaterThan(0);
    });

    test('content field is the full message', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      const results = cs.search('social');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].content).toContain('social media');
    });
  });

  describe('scoring', () => {
    test('minScore filters low relevance', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      cs.indexSession('s2', session2);
      const all = cs.search('budget');
      const filtered = cs.search('budget', { minScore: 0.05 });
      expect(filtered.length).toBeLessThanOrEqual(all.length);
    });
  });

  describe('getStats', () => {
    test('returns accurate stats', () => {
      const cs = new ConversationSearch();
      expect(cs.getStats().totalSessions).toBe(0);
      cs.indexSession('s1', session1);
      cs.indexSession('s2', session2);
      const stats = cs.getStats();
      expect(stats.totalSessions).toBe(2);
      expect(stats.totalMessages).toBe(6);
      expect(stats.totalTerms).toBeGreaterThan(0);
    });
  });

  describe('clear', () => {
    test('clears all data', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      cs.clear();
      expect(cs.getStats().totalSessions).toBe(0);
      expect(cs.search('budget')).toHaveLength(0);
    });
  });

  describe('no indexed sessions', () => {
    test('search returns empty with no sessions', () => {
      const cs = new ConversationSearch();
      expect(cs.search('anything')).toHaveLength(0);
    });
  });

  describe('multi-term ranking', () => {
    test('session with best match appears first', () => {
      const cs = new ConversationSearch();
      cs.indexSession('s1', session1);
      cs.indexSession('s2', session2);
      const results = cs.search('Q3 budget');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].sessionId).toBe('s1');
    });
  });
});
