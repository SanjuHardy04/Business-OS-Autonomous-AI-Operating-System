import { randomUUID } from 'crypto';
import { z } from 'zod';

export const KANBAN_LANES = ['to_review', 'approved', 'rejected'] as const;
export type KanbanLane = typeof KANBAN_LANES[number];

export const KanbanCardSchema = z.object({
  id: z.string(),
  agentId: z.string().min(1),
  agentName: z.string().default(''),
  title: z.string().min(1),
  description: z.string().default(''),
  diffText: z.string().default(''),
  lane: z.enum(KANBAN_LANES),
  reviewedBy: z.string().nullable().default(null),
  reviewedAt: z.string().nullable().default(null),
  note: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type KanbanCard = z.infer<typeof KanbanCardSchema>;

export const CreateCardSchema = z.object({
  agentId: z.string().min(1),
  agentName: z.string().default(''),
  title: z.string().min(1, 'Title is required'),
  description: z.string().default(''),
  diffText: z.string().default(''),
});
export type CreateCardInput = z.input<typeof CreateCardSchema>;

export const MoveCardSchema = z.object({
  lane: z.enum(KANBAN_LANES),
  reviewedBy: z.string().optional(),
  note: z.string().optional(),
});
export type MoveCardInput = z.infer<typeof MoveCardSchema>;

export const KanbanCommentSchema = z.object({
  id: z.string(),
  cardId: z.string(),
  author: z.string().min(1),
  text: z.string().min(1),
  createdAt: z.string(),
});
export type KanbanComment = z.infer<typeof KanbanCommentSchema>;

export const AddCommentSchema = z.object({
  author: z.string().min(1, 'Author is required'),
  text: z.string().min(1, 'Comment text is required'),
});
export type AddCommentInput = z.infer<typeof AddCommentSchema>;

export const KanbanStatsSchema = z.object({
  toReview: z.number().int().nonnegative(),
  approved: z.number().int().nonnegative(),
  rejected: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
});
export type KanbanStats = z.infer<typeof KanbanStatsSchema>;

export class KanbanEngine {
  private cards: Map<string, KanbanCard> = new Map();
  private comments: Map<string, KanbanComment[]> = new Map();

  createCard(input: CreateCardInput): KanbanCard {
    const parsed = CreateCardSchema.parse(input);
    const now = new Date().toISOString();
    const card: KanbanCard = {
      id: `kb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      agentId: parsed.agentId,
      agentName: parsed.agentName,
      title: parsed.title,
      description: parsed.description,
      diffText: parsed.diffText,
      lane: 'to_review',
      reviewedBy: null,
      reviewedAt: null,
      note: null,
      createdAt: now,
      updatedAt: now,
    };
    this.cards.set(card.id, card);
    this.comments.set(card.id, []);
    return { ...card };
  }

  getCard(id: string): KanbanCard | undefined {
    const card = this.cards.get(id);
    return card ? { ...card } : undefined;
  }

  listCards(lane?: KanbanLane): KanbanCard[] {
    const all = Array.from(this.cards.values());
    const filtered = lane ? all.filter(c => c.lane === lane) : all;
    return filtered
      .sort((a, b) => {
        const cmp = b.createdAt.localeCompare(a.createdAt);
        if (cmp !== 0) return cmp;
        return b.id.localeCompare(a.id);
      })
      .map(c => ({ ...c }));
  }

  moveCard(id: string, input: MoveCardInput): KanbanCard | undefined {
    const parsed = MoveCardSchema.parse(input);
    const card = this.cards.get(id);
    if (!card) return undefined;

    const now = new Date().toISOString();
    card.lane = parsed.lane;
    card.updatedAt = now;

    if (parsed.lane !== 'to_review') {
      card.reviewedAt = now;
      card.reviewedBy = parsed.reviewedBy ?? null;
      card.note = parsed.note ?? null;
    } else {
      card.reviewedAt = null;
      card.reviewedBy = null;
      card.note = null;
    }

    return { ...card };
  }

  deleteCard(id: string): boolean {
    const existed = this.cards.has(id);
    this.cards.delete(id);
    this.comments.delete(id);
    return existed;
  }

  addComment(cardId: string, input: AddCommentInput): KanbanComment | undefined {
    if (!this.cards.has(cardId)) return undefined;
    const parsed = AddCommentSchema.parse(input);
    const comment: KanbanComment = {
      id: `kc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      cardId,
      author: parsed.author,
      text: parsed.text,
      createdAt: new Date().toISOString(),
    };
    const existing = this.comments.get(cardId) ?? [];
    existing.push(comment);
    this.comments.set(cardId, existing);
    return { ...comment };
  }

  getComments(cardId: string): KanbanComment[] {
    if (!this.cards.has(cardId)) return [];
    const existing = this.comments.get(cardId) ?? [];
    return existing.map(c => ({ ...c }));
  }

  getStats(): KanbanStats {
    const all = Array.from(this.cards.values());
    const toReview = all.filter(c => c.lane === 'to_review').length;
    const approved = all.filter(c => c.lane === 'approved').length;
    const rejected = all.filter(c => c.lane === 'rejected').length;
    return { toReview, approved, rejected, total: all.length };
  }

  clear(): void {
    this.cards.clear();
    this.comments.clear();
  }

  exportData(): { cards: KanbanCard[]; comments: Record<string, KanbanComment[]> } {
    const commentExport: Record<string, KanbanComment[]> = {};
    for (const [cardId, commentList] of this.comments) {
      commentExport[cardId] = commentList.map(c => ({ ...c }));
    }
    return {
      cards: Array.from(this.cards.values()).map(c => ({ ...c })),
      comments: commentExport,
    };
  }

  importData(data: { cards: KanbanCard[]; comments: Record<string, KanbanComment[]> }): { cardsImported: number } {
    for (const card of data.cards) {
      const parsed = KanbanCardSchema.parse(card);
      this.cards.set(parsed.id, parsed);
      this.comments.set(parsed.id, []);
    }
    for (const [cardId, commentList] of Object.entries(data.comments)) {
      if (this.cards.has(cardId)) {
        const validated = commentList.map(c => KanbanCommentSchema.parse(c));
        this.comments.set(cardId, validated);
      }
    }
    return { cardsImported: data.cards.length };
  }
}

export const kanbanEngine = new KanbanEngine();
