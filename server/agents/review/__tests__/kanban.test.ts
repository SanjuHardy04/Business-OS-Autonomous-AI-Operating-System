import { describe, it, expect, beforeEach } from 'bun:test';
import {
  KanbanEngine, kanbanEngine,
  KanbanCardSchema, KanbanCommentSchema, CreateCardSchema,
  MoveCardSchema, AddCommentSchema, KanbanStatsSchema,
} from '../kanban';

function createEngine() {
  return new KanbanEngine();
}

describe('KanbanEngine — Zod Schemas', () => {
  it('validates KanbanCard with defaults', () => {
    const card = KanbanCardSchema.parse({
      id: 'kb-1', agentId: 'agent-1', title: 'Test',
      lane: 'to_review', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    expect(card.id).toBe('kb-1');
    expect(card.agentName).toBe('');
    expect(card.description).toBe('');
    expect(card.diffText).toBe('');
    expect(card.reviewedBy).toBeNull();
    expect(card.note).toBeNull();
  });

  it('validates KanbanCard with all fields', () => {
    const card = KanbanCardSchema.parse({
      id: 'kb-2', agentId: 'agent-1', agentName: 'WriterBot',
      title: 'Review this', description: 'Desc', diffText: 'diff --git a/x.ts',
      lane: 'approved', reviewedBy: 'boss', reviewedAt: new Date().toISOString(),
      note: 'looks good', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    expect(card.lane).toBe('approved');
    expect(card.reviewedBy).toBe('boss');
    expect(card.note).toBe('looks good');
  });

  it('validates KanbanComment', () => {
    const comment = KanbanCommentSchema.parse({
      id: 'kc-1', cardId: 'kb-1', author: 'boss', text: 'Fix this',
      createdAt: new Date().toISOString(),
    });
    expect(comment.author).toBe('boss');
  });

  it('validates CreateCardSchema', () => {
    const result = CreateCardSchema.parse({
      agentId: 'agent-1', title: 'Test title',
    });
    expect(result.title).toBe('Test title');
    expect(result.description).toBe('');
    expect(result.diffText).toBe('');
  });

  it('rejects CreateCardSchema without title', () => {
    expect(() => CreateCardSchema.parse({ agentId: 'agent-1' })).toThrow();
  });

  it('rejects CreateCardSchema with empty title', () => {
    expect(() => CreateCardSchema.parse({ agentId: 'agent-1', title: '' })).toThrow();
  });

  it('validates MoveCardSchema', () => {
    const result = MoveCardSchema.parse({ lane: 'approved' });
    expect(result.lane).toBe('approved');
    expect(result.reviewedBy).toBeUndefined();
  });

  it('rejects MoveCardSchema with invalid lane', () => {
    expect(() => MoveCardSchema.parse({ lane: 'invalid' })).toThrow();
  });

  it('validates AddCommentSchema', () => {
    const result = AddCommentSchema.parse({ author: 'boss', text: 'Nice' });
    expect(result.text).toBe('Nice');
  });

  it('rejects AddCommentSchema with empty text', () => {
    expect(() => AddCommentSchema.parse({ author: 'boss', text: '' })).toThrow();
  });

  it('validates KanbanStats', () => {
    const stats = KanbanStatsSchema.parse({ toReview: 3, approved: 5, rejected: 1, total: 9 });
    expect(stats.toReview).toBe(3);
    expect(stats.total).toBe(9);
  });
});

describe('KanbanEngine — CRUD', () => {
  let engine: KanbanEngine;

  beforeEach(() => {
    engine = createEngine();
  });

  it('creates a card and returns it in to_review lane', () => {
    const card = engine.createCard({ agentId: 'agent-1', title: 'Test card' });
    expect(card.id).toBeDefined();
    expect(card.id).toMatch(/^kb-/);
    expect(card.title).toBe('Test card');
    expect(card.lane).toBe('to_review');
    expect(card.createdAt).toBeDefined();
    expect(card.reviewedBy).toBeNull();
  });

  it('creates a card with optional fields', () => {
    const card = engine.createCard({
      agentId: 'agent-1', agentName: 'WriterBot',
      title: 'Diff review', description: 'Check this diff',
      diffText: '--- a/file.ts\n+++ b/file.ts\n+new code',
    });
    expect(card.agentName).toBe('WriterBot');
    expect(card.description).toBe('Check this diff');
    expect(card.diffText).toContain('new code');
  });

  it('getCard returns undefined for missing card', () => {
    expect(engine.getCard('nonexistent')).toBeUndefined();
  });

  it('getCard returns a copy of the card', () => {
    const card = engine.createCard({ agentId: 'agent-1', title: 'Test' });
    const fetched = engine.getCard(card.id)!;
    expect(fetched.title).toBe('Test');
    fetched.title = 'mutated';
    const refetched = engine.getCard(card.id)!;
    expect(refetched.title).toBe('Test');
  });

  it('listCards returns all cards sorted newest first', async () => {
    engine.createCard({ agentId: 'agent-1', title: 'First' });
    await new Promise(r => setTimeout(r, 5));
    engine.createCard({ agentId: 'agent-1', title: 'Second' });
    const all = engine.listCards();
    expect(all).toHaveLength(2);
    expect(all[0].title).toBe('Second');
    expect(all[1].title).toBe('First');
  });

  it('listCards filters by lane', () => {
    const card = engine.createCard({ agentId: 'agent-1', title: 'Test' });
    engine.moveCard(card.id, { lane: 'approved' });
    engine.createCard({ agentId: 'agent-1', title: 'Pending' });

    const approved = engine.listCards('approved');
    expect(approved).toHaveLength(1);
    expect(approved[0].title).toBe('Test');

    const toReview = engine.listCards('to_review');
    expect(toReview).toHaveLength(1);
    expect(toReview[0].title).toBe('Pending');
  });

  it('deleteCard removes the card', () => {
    const card = engine.createCard({ agentId: 'agent-1', title: 'Delete me' });
    expect(engine.getCard(card.id)).toBeDefined();
    expect(engine.deleteCard(card.id)).toBe(true);
    expect(engine.getCard(card.id)).toBeUndefined();
  });

  it('deleteCard returns false for non-existent card', () => {
    expect(engine.deleteCard('nonexistent')).toBe(false);
  });
});

describe('KanbanEngine — Lane Transitions', () => {
  let engine: KanbanEngine;

  beforeEach(() => {
    engine = createEngine();
  });

  it('moveCard transitions to approved with reviewer info', () => {
    const card = engine.createCard({ agentId: 'agent-1', title: 'Review this' });
    const moved = engine.moveCard(card.id, { lane: 'approved', reviewedBy: 'boss', note: 'LGTM' });
    expect(moved).toBeDefined();
    expect(moved!.lane).toBe('approved');
    expect(moved!.reviewedBy).toBe('boss');
    expect(moved!.note).toBe('LGTM');
    expect(moved!.reviewedAt).toBeDefined();
  });

  it('moveCard transitions to rejected', () => {
    const card = engine.createCard({ agentId: 'agent-1', title: 'Fix this' });
    const moved = engine.moveCard(card.id, { lane: 'rejected', reviewedBy: 'boss', note: 'Needs changes' });
    expect(moved!.lane).toBe('rejected');
    expect(moved!.note).toBe('Needs changes');
  });

  it('moveCard back to to_review clears review metadata', () => {
    const card = engine.createCard({ agentId: 'agent-1', title: 'Revert' });
    engine.moveCard(card.id, { lane: 'approved', reviewedBy: 'boss' });
    const moved = engine.moveCard(card.id, { lane: 'to_review' });
    expect(moved!.lane).toBe('to_review');
    expect(moved!.reviewedBy).toBeNull();
    expect(moved!.reviewedAt).toBeNull();
    expect(moved!.note).toBeNull();
  });

  it('moveCard returns undefined for non-existent card', () => {
    expect(engine.moveCard('nonexistent', { lane: 'approved' })).toBeUndefined();
  });

  it('rejects moveCard with invalid lane', () => {
    const card = engine.createCard({ agentId: 'agent-1', title: 'Test' });
    expect(() => engine.moveCard(card.id, { lane: 'invalid' as any })).toThrow();
  });
});

describe('KanbanEngine — Comments', () => {
  let engine: KanbanEngine;
  let cardId: string;

  beforeEach(() => {
    engine = createEngine();
    const card = engine.createCard({ agentId: 'agent-1', title: 'Test' });
    cardId = card.id;
  });

  it('adds a comment to a card', () => {
    const comment = engine.addComment(cardId, { author: 'boss', text: 'Check line 42' });
    expect(comment).toBeDefined();
    expect(comment!.author).toBe('boss');
    expect(comment!.text).toBe('Check line 42');
    expect(comment!.cardId).toBe(cardId);
    expect(comment!.id).toMatch(/^kc-/);
  });

  it('getComments returns comments for a card', () => {
    engine.addComment(cardId, { author: 'boss', text: 'First' });
    engine.addComment(cardId, { author: 'dev', text: 'Second' });
    const comments = engine.getComments(cardId);
    expect(comments).toHaveLength(2);
  });

  it('addComment returns undefined for non-existent card', () => {
    expect(engine.addComment('nonexistent', { author: 'boss', text: 'Hi' })).toBeUndefined();
  });

  it('getComments returns empty array for non-existent card', () => {
    expect(engine.getComments('nonexistent')).toEqual([]);
  });

  it('getComments returns empty array for card with no comments', () => {
    expect(engine.getComments(cardId)).toEqual([]);
  });

  it('getComments returns copies that cannot be mutated', () => {
    engine.addComment(cardId, { author: 'boss', text: 'Original' });
    const comments = engine.getComments(cardId);
    comments[0].text = 'Mutated';
    const refetched = engine.getComments(cardId);
    expect(refetched[0].text).toBe('Original');
  });
});

describe('KanbanEngine — Stats', () => {
  let engine: KanbanEngine;

  beforeEach(() => {
    engine = createEngine();
  });

  it('returns zeros for empty board', () => {
    const stats = engine.getStats();
    expect(stats).toEqual({ toReview: 0, approved: 0, rejected: 0, total: 0 });
  });

  it('returns correct lane counts', () => {
    const c1 = engine.createCard({ agentId: 'agent-1', title: 'One' });
    engine.createCard({ agentId: 'agent-1', title: 'Two' });
    engine.createCard({ agentId: 'agent-1', title: 'Three' });
    engine.moveCard(c1.id, { lane: 'approved' });

    const stats = engine.getStats();
    expect(stats.toReview).toBe(2);
    expect(stats.approved).toBe(1);
    expect(stats.rejected).toBe(0);
    expect(stats.total).toBe(3);
  });
});

describe('KanbanEngine — Clear', () => {
  it('clear removes all cards and comments', () => {
    const engine = createEngine();
    const card = engine.createCard({ agentId: 'agent-1', title: 'Test' });
    engine.addComment(card.id, { author: 'boss', text: 'comment' });
    engine.clear();
    expect(engine.listCards()).toHaveLength(0);
    expect(engine.getComments(card.id)).toEqual([]);
  });
});

describe('KanbanEngine — Export/Import', () => {
  it('exports and imports data', () => {
    const engine = createEngine();
    const card = engine.createCard({ agentId: 'agent-1', title: 'Test', diffText: 'diff content' });
    engine.moveCard(card.id, { lane: 'approved', reviewedBy: 'boss' });
    engine.addComment(card.id, { author: 'boss', text: 'nice' });

    const exported = engine.exportData();
    expect(exported.cards).toHaveLength(1);
    expect(exported.cards[0].lane).toBe('approved');
    expect(exported.comments[card.id]).toHaveLength(1);

    const engine2 = createEngine();
    const result = engine2.importData(exported);
    expect(result.cardsImported).toBe(1);
    expect(engine2.getCard(card.id)!.title).toBe('Test');
    expect(engine2.getComments(card.id)).toHaveLength(1);
  });

  it('importData skips orphan comments', () => {
    const engine = createEngine();
    const result = engine.importData({
      cards: [],
      comments: { 'orphan-card': [{ id: 'kc-1', cardId: 'orphan-card', author: 'boss', text: 'orphan', createdAt: new Date().toISOString() }] },
    });
    expect(result.cardsImported).toBe(0);
  });
});

describe('KanbanEngine — Singleton', () => {
  it('kanbanEngine singleton is an instance and has expected methods', () => {
    expect(kanbanEngine).toBeInstanceOf(KanbanEngine);
    expect(typeof kanbanEngine.createCard).toBe('function');
    expect(typeof kanbanEngine.getStats).toBe('function');
    expect(typeof kanbanEngine.clear).toBe('function');
  });
});

describe('KanbanEngine — Edge Cases', () => {
  it('handles many comments on one card', () => {
    const engine = createEngine();
    const card = engine.createCard({ agentId: 'agent-1', title: 'Popular' });
    for (let i = 0; i < 50; i++) {
      engine.addComment(card.id, { author: `user${i}`, text: `Comment ${i}` });
    }
    expect(engine.getComments(card.id)).toHaveLength(50);
  });

  it('deleteCard also removes comments', () => {
    const engine = createEngine();
    const card = engine.createCard({ agentId: 'agent-1', title: 'Test' });
    engine.addComment(card.id, { author: 'boss', text: 'comment' });
    engine.deleteCard(card.id);
    expect(engine.getComments(card.id)).toEqual([]);
  });

  it('createCard with empty description and diffText is fine', () => {
    const engine = createEngine();
    const card = engine.createCard({ agentId: 'agent-1', title: 'Minimal' });
    expect(card.description).toBe('');
    expect(card.diffText).toBe('');
  });
});
