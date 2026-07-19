import * as React from 'react';
import { useState, useEffect, useCallback } from 'react';
import {
  Kanban, Plus, X, Check, ChevronDown, ChevronRight,
  Loader2, RefreshCw, MessageSquare, Send, User,
  AlertCircle, Clock, ArrowRight,
} from 'lucide-react';
import { api } from '../../api/client';
import type { KanbanCard, KanbanComment, KanbanStats } from '../../../server/agents/review/kanban';

const LANES = ['to_review', 'approved', 'rejected'] as const;
const LANE_LABELS: Record<string, string> = {
  to_review: 'To Review',
  approved: 'Approved',
  rejected: 'Rejected',
};
const LANE_COLORS: Record<string, string> = {
  to_review: 'border-l-amber-400 dark:border-l-amber-500',
  approved: 'border-l-emerald-400 dark:border-l-emerald-500',
  rejected: 'border-l-rose-400 dark:border-l-rose-500',
};
const LANE_BG: Record<string, string> = {
  to_review: 'bg-amber-50/60 dark:bg-amber-950/10',
  approved: 'bg-emerald-50/60 dark:bg-emerald-950/10',
  rejected: 'bg-rose-50/60 dark:bg-rose-950/10',
};

type ViewState = 'board' | 'detail' | 'create';

export function ReviewBoard() {
  const [cards, setCards] = useState<KanbanCard[]>([]);
  const [stats, setStats] = useState<KanbanStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<ViewState>('board');
  const [selectedCard, setSelectedCard] = useState<KanbanCard | null>(null);
  const [comments, setComments] = useState<KanbanComment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [commentAuthor, setCommentAuthor] = useState('Human Reviewer');
  const [expandedCards, setExpandedCards] = useState<Set<string>>(new Set());
  const [actionMsg, setActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [createForm, setCreateForm] = useState({
    agentId: '',
    agentName: '',
    title: '',
    description: '',
    diffText: '',
  });

  const showAction = (type: 'success' | 'error', text: string) => {
    setActionMsg({ type, text });
    setTimeout(() => setActionMsg(null), 3000);
  };

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [cardsRes, statsRes] = await Promise.all([
        api.reviewBoard.listCards(),
        api.reviewBoard.getStats(),
      ]);
      setCards(cardsRes.cards);
      setStats(statsRes);
      setError(null);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to load review board');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const loadCardDetail = async (card: KanbanCard) => {
    setSelectedCard(card);
    setView('detail');
    try {
      const res = await api.reviewBoard.getCard(card.id);
      setComments(res.comments);
    } catch {
      setComments([]);
    }
  };

  const handleMoveCard = async (id: string, lane: string) => {
    try {
      await api.reviewBoard.moveCard(id, { lane, reviewedBy: 'Human Reviewer' });
      showAction('success', `Moved to ${LANE_LABELS[lane]}`);
      loadAll();
      if (selectedCard?.id === id) {
        setSelectedCard(prev => prev ? { ...prev, lane: lane as typeof prev.lane, reviewedBy: 'Human Reviewer', reviewedAt: new Date().toISOString() } : null);
      }
    } catch {
      showAction('error', 'Failed to move card');
    }
  };

  const handleDeleteCard = async (id: string) => {
    try {
      await api.reviewBoard.deleteCard(id);
      showAction('success', 'Card deleted');
      setView('board');
      setSelectedCard(null);
      loadAll();
    } catch {
      showAction('error', 'Failed to delete card');
    }
  };

  const handleAddComment = async () => {
    if (!selectedCard || !newComment.trim()) return;
    try {
      await api.reviewBoard.addComment(selectedCard.id, {
        author: commentAuthor,
        text: newComment.trim(),
      });
      setNewComment('');
      const res = await api.reviewBoard.getComments(selectedCard.id);
      setComments(res.comments);
      showAction('success', 'Comment added');
    } catch {
      showAction('error', 'Failed to add comment');
    }
  };

  const handleCreateCard = async () => {
    if (!createForm.title.trim() || !createForm.agentId.trim()) return;
    try {
      await api.reviewBoard.createCard(createForm);
      showAction('success', 'Card created');
      setView('board');
      setCreateForm({ agentId: '', agentName: '', title: '', description: '', diffText: '' });
      loadAll();
    } catch {
      showAction('error', 'Failed to create card');
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedCards(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const getLaneCards = (lane: string) => cards.filter(c => c.lane === lane);

  if (loading && cards.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="size-6 animate-spin text-[#8a8075] dark:text-[#87807a]" />
      </div>
    );
  }

  return (
    <div className="space-y-4 select-none">
      {actionMsg && (
        <div className={`fixed top-20 right-4 z-50 px-4 py-2.5 rounded-xl border text-xs font-medium shadow-lg backdrop-blur-sm animate-in slide-in-from-right ${actionMsg.type === 'success' ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200' : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'}`}>
          {actionMsg.text}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/20 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
          <AlertCircle className="size-3.5 inline mr-1.5 -mt-0.5" />{error}
        </div>
      )}

      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Kanban className="size-5 text-[#2b6f4c] dark:text-[#4ade80]" />
          <h2 className="text-sm font-semibold text-[#1c1917] dark:text-[#f0ece6]">Review Board</h2>
        </div>
        <div className="flex items-center gap-2">
          {stats && (
            <div className="flex items-center gap-3 text-[10px] text-[#57534e] dark:text-[#a8a09a] bg-white dark:bg-[#1c1917] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg px-3 py-1.5">
              <span>To Review: <span className="font-semibold text-[#d97706] dark:text-[#fbbf24]">{stats.toReview}</span></span>
              <span>Approved: <span className="font-semibold text-[#2b6f4c] dark:text-[#4ade80]">{stats.approved}</span></span>
              <span>Rejected: <span className="font-semibold text-[#dc2626] dark:text-[#ef4444]">{stats.rejected}</span></span>
              <span className="text-[#8a8075] dark:text-[#87807a]">Total: {stats.total}</span>
            </div>
          )}
          <button onClick={loadAll} className="p-1.5 rounded-lg hover:bg-[#f8f6f2] dark:hover:bg-[#141210] text-[#8a8075] dark:text-[#87807a] hover:text-[#1c1917] dark:hover:text-[#f0ece6] transition-colors">
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button onClick={() => setView(view === 'create' ? 'board' : 'create')} className="flex items-center gap-1.5 px-3 py-1.5 bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] rounded-lg text-xs font-medium hover:opacity-90 transition-all active:scale-95">
            <Plus className="size-3.5" />
            <span>New Card</span>
          </button>
        </div>
      </div>

      {view === 'create' && (
        <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4 space-y-3">
          <div className="text-xs font-semibold text-[#1c1917] dark:text-[#f0ece6]">Create Review Card</div>
          <div className="grid grid-cols-2 gap-3">
            <input placeholder="Agent ID *" value={createForm.agentId} onChange={e => setCreateForm(p => ({ ...p, agentId: e.target.value }))} className="col-span-2 sm:col-span-1 px-3 py-2 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder:text-[#8a8075] dark:placeholder:text-[#87807a] focus:outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]" />
            <input placeholder="Agent Name" value={createForm.agentName} onChange={e => setCreateForm(p => ({ ...p, agentName: e.target.value }))} className="col-span-2 sm:col-span-1 px-3 py-2 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder:text-[#8a8075] dark:placeholder:text-[#87807a] focus:outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]" />
          </div>
          <input placeholder="Title *" value={createForm.title} onChange={e => setCreateForm(p => ({ ...p, title: e.target.value }))} className="w-full px-3 py-2 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder:text-[#8a8075] dark:placeholder:text-[#87807a] focus:outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]" />
          <textarea placeholder="Description" value={createForm.description} onChange={e => setCreateForm(p => ({ ...p, description: e.target.value }))} rows={2} className="w-full px-3 py-2 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder:text-[#8a8075] dark:placeholder:text-[#87807a] focus:outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80] resize-none" />
          <textarea placeholder="Diff / Code Changes" value={createForm.diffText} onChange={e => setCreateForm(p => ({ ...p, diffText: e.target.value }))} rows={3} className="w-full px-3 py-2 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder:text-[#8a8075] dark:placeholder:text-[#87807a] focus:outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80] resize-none font-mono" />
          <div className="flex justify-end gap-2">
            <button onClick={() => setView('board')} className="px-3 py-1.5 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] text-xs text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-colors">Cancel</button>
            <button onClick={handleCreateCard} disabled={!createForm.title.trim() || !createForm.agentId.trim()} className="px-3 py-1.5 rounded-lg bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] text-xs font-medium hover:opacity-90 disabled:opacity-40 transition-all active:scale-95">Create Card</button>
          </div>
        </div>
      )}

      {view === 'detail' && selectedCard && (
        <div className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] p-4 space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${selectedCard.lane === 'to_review' ? 'border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/20' : selectedCard.lane === 'approved' ? 'border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/20' : 'border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/20'}`}>
                  {LANE_LABELS[selectedCard.lane]}
                </span>
                {selectedCard.agentName && (
                  <span className="text-[10px] text-[#57534e] dark:text-[#a8a09a]">{selectedCard.agentName}</span>
                )}
              </div>
              <h3 className="text-sm font-semibold text-[#1c1917] dark:text-[#f0ece6]">{selectedCard.title}</h3>
              {selectedCard.description && (
                <p className="text-xs text-[#57534e] dark:text-[#a8a09a] mt-1">{selectedCard.description}</p>
              )}
            </div>
            <button onClick={() => { setView('board'); setSelectedCard(null); }} className="p-1 rounded-lg hover:bg-[#f8f6f2] dark:hover:bg-[#141210] text-[#8a8075] dark:text-[#87807a] hover:text-[#1c1917] dark:hover:text-[#f0ece6] transition-colors">
              <X className="size-4" />
            </button>
          </div>

          {selectedCard.diffText && (
            <div>
              <div className="text-[10px] font-semibold text-[#8a8075] dark:text-[#87807a] uppercase tracking-wider mb-1.5">Diff</div>
              <pre className="text-[11px] font-mono bg-[#f8f6f2] dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] rounded-lg p-3 overflow-x-auto text-[#57534e] dark:text-[#a8a09a] leading-relaxed max-h-48 overflow-y-auto">{selectedCard.diffText}</pre>
            </div>
          )}

          {selectedCard.reviewedBy && (
            <div className="flex items-center gap-3 text-[10px] text-[#57534e] dark:text-[#a8a09a]">
              <span>Reviewed by: <span className="font-medium text-[#1c1917] dark:text-[#f0ece6]">{selectedCard.reviewedBy}</span></span>
              {selectedCard.reviewedAt && (
                <span>{new Date(selectedCard.reviewedAt).toLocaleString()}</span>
              )}
              {selectedCard.note && (
                <span>Note: <span className="italic">{selectedCard.note}</span></span>
              )}
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            {selectedCard.lane !== 'approved' && (
              <button onClick={() => handleMoveCard(selectedCard.id, 'approved')} className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 dark:bg-emerald-500 text-white dark:text-[#141210] text-xs font-medium hover:opacity-90 transition-all active:scale-95">
                <Check className="size-3.5" />
                <span>Approve</span>
              </button>
            )}
            {selectedCard.lane !== 'rejected' && (
              <button onClick={() => handleMoveCard(selectedCard.id, 'rejected')} className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 dark:bg-rose-500 text-white text-xs font-medium hover:opacity-90 transition-all active:scale-95">
                <X className="size-3.5" />
                <span>Reject</span>
              </button>
            )}
            {selectedCard.lane !== 'to_review' && (
              <button onClick={() => handleMoveCard(selectedCard.id, 'to_review')} className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] text-xs text-[#57534e] dark:text-[#a8a09a] hover:bg-[#f8f6f2] dark:hover:bg-[#141210] transition-all active:scale-95">
                <ArrowRight className="size-3.5" />
                <span>Send Back</span>
              </button>
            )}
            <button onClick={() => handleDeleteCard(selectedCard.id)} className="ml-auto px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-500/30 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/10 transition-all active:scale-95">
              Delete
            </button>
          </div>

          <div className="border-t border-[#e8e4de] dark:border-[#2a2724] pt-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1c1917] dark:text-[#f0ece6]">
              <MessageSquare className="size-3.5" />
              <span>Comments ({comments.length})</span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto">
              {comments.length === 0 && (
                <p className="text-[10px] text-[#8a8075] dark:text-[#87807a] italic">No comments yet</p>
              )}
              {comments.map(c => (
                <div key={c.id} className="flex gap-2.5 text-xs bg-[#f8f6f2] dark:bg-[#141210] rounded-lg p-2.5">
                  <div className="size-6 rounded-full bg-[#e8e4de] dark:bg-[#2a2724] flex items-center justify-center flex-shrink-0">
                    <User className="size-3 text-[#8a8075] dark:text-[#87807a]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[#1c1917] dark:text-[#f0ece6]">{c.author}</span>
                      <span className="text-[10px] text-[#8a8075] dark:text-[#87807a]">{new Date(c.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-[#57534e] dark:text-[#a8a09a] mt-0.5">{c.text}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                placeholder="Your name"
                value={commentAuthor}
                onChange={e => setCommentAuthor(e.target.value)}
                className="w-28 px-2.5 py-2 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder:text-[#8a8075] dark:placeholder:text-[#87807a] focus:outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]"
              />
              <input
                placeholder="Add a comment..."
                value={newComment}
                onChange={e => setNewComment(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAddComment(); } }}
                className="flex-1 px-3 py-2 rounded-lg border border-[#e8e4de] dark:border-[#2a2724] bg-[#f8f6f2] dark:bg-[#141210] text-xs text-[#1c1917] dark:text-[#f0ece6] placeholder:text-[#8a8075] dark:placeholder:text-[#87807a] focus:outline-none focus:border-[#2b6f4c] dark:focus:border-[#4ade80]"
              />
              <button onClick={handleAddComment} disabled={!newComment.trim()} className="p-2 rounded-lg bg-[#2b6f4c] dark:bg-[#4ade80] text-white dark:text-[#141210] hover:opacity-90 disabled:opacity-40 transition-all active:scale-95">
                <Send className="size-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {view === 'board' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {LANES.map(lane => (
            <div key={lane} className="rounded-xl border border-[#e8e4de] dark:border-[#2a2724] bg-white dark:bg-[#1c1917] flex flex-col min-h-[300px]">
              <div className={`flex items-center justify-between px-3 py-2.5 border-b border-[#e8e4de] dark:border-[#2a2724] ${LANE_BG[lane]} rounded-t-xl`}>
                <span className="text-xs font-semibold text-[#1c1917] dark:text-[#f0ece6]">{LANE_LABELS[lane]}</span>
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-white dark:bg-[#141210] border border-[#e8e4de] dark:border-[#2a2724] text-[#57534e] dark:text-[#a8a09a]">{getLaneCards(lane).length}</span>
              </div>

              <div className="flex-1 p-2 space-y-2 overflow-y-auto max-h-[calc(100vh-320px)]">
                {getLaneCards(lane).length === 0 && (
                  <div className="flex items-center justify-center h-24 text-[10px] text-[#8a8075] dark:text-[#87807a] italic">
                    No cards
                  </div>
                )}
                {getLaneCards(lane).map(card => (
                  <div key={card.id} className={`border border-[#e8e4de] dark:border-[#2a2724] rounded-lg bg-white dark:bg-[#1c1917] hover:border-[#d6d0c8] dark:hover:border-[#3a3734] transition-colors cursor-pointer border-l-4 ${LANE_COLORS[card.lane]}`}>
                    <div onClick={() => loadCardDetail(card)} className="p-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium text-[#1c1917] dark:text-[#f0ece6] truncate">{card.title}</div>
                          <div className="text-[10px] text-[#8a8075] dark:text-[#87807a] mt-0.5 flex items-center gap-2">
                            {card.agentName && <span className="truncate">{card.agentName}</span>}
                            <span className="flex items-center gap-0.5"><Clock className="size-2.5" />{new Date(card.createdAt).toLocaleDateString()}</span>
                          </div>
                        </div>
                        <button onClick={e => { e.stopPropagation(); toggleExpand(card.id); }} className="p-0.5 rounded hover:bg-[#f8f6f2] dark:hover:bg-[#141210] text-[#8a8075] dark:text-[#87807a]">
                          {expandedCards.has(card.id) ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
                        </button>
                      </div>

                      {card.description && (
                        <p className="text-[10px] text-[#57534e] dark:text-[#a8a09a] mt-1.5 line-clamp-2">{card.description}</p>
                      )}

                      {expandedCards.has(card.id) && card.diffText && (
                        <pre className="text-[10px] font-mono bg-[#f8f6f2] dark:bg-[#141210] rounded-md p-2 mt-2 overflow-x-auto text-[#57534e] dark:text-[#a8a09a] max-h-24 overflow-y-auto">{card.diffText}</pre>
                      )}
                    </div>
                    {card.lane === 'to_review' && (
                      <div className="flex border-t border-[#e8e4de] dark:border-[#2a2724]">
                        <button onClick={() => handleMoveCard(card.id, 'approved')} className="flex-1 flex items-center justify-center gap-1 py-1.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/10 transition-colors rounded-bl-lg">
                          <Check className="size-3" />Approve
                        </button>
                        <div className="w-px bg-[#e8e4de] dark:bg-[#2a2724]" />
                        <button onClick={() => handleMoveCard(card.id, 'rejected')} className="flex-1 flex items-center justify-center gap-1 py-1.5 text-[10px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/10 transition-colors rounded-br-lg">
                          <X className="size-3" />Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
