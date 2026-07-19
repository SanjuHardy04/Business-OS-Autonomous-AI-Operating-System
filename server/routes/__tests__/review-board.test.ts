import { describe, it, expect, beforeEach } from 'bun:test';
import { Hono } from 'hono';
import { kanbanEngine } from '../../agents/review/kanban';
import { reviewBoardRoutes } from '../review-board';

function createApp() {
  const app = new Hono();
  app.route('/api/review-board', reviewBoardRoutes);
  return app;
}

describe('Review Board Routes', () => {
  let app: Hono;

  beforeEach(() => {
    kanbanEngine.clear();
    app = createApp();
  });

  it('GET / returns service status', async () => {
    const res = await app.request('/api/review-board');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.service).toBe('review-board');
    expect(body.status).toBe('ok');
  });

  it('GET /cards returns empty list', async () => {
    const res = await app.request('/api/review-board/cards');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.cards).toEqual([]);
    expect(body.total).toBe(0);
  });

  it('POST /cards creates a card', async () => {
    const res = await app.request('/api/review-board/cards', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'agent-1', title: 'Test card' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.card.title).toBe('Test card');
    expect(body.card.lane).toBe('to_review');
    expect(body.card.id).toMatch(/^kb-/);
  });

  it('POST /cards rejects missing title', async () => {
    const res = await app.request('/api/review-board/cards', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'agent-1' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Validation failed');
  });

  it('GET /cards/:id returns a card', async () => {
    const create = await app.request('/api/review-board/cards', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'agent-1', title: 'Detail test' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { card: created } = await create.json();

    const res = await app.request(`/api/review-board/cards/${created.id}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.card.title).toBe('Detail test');
    expect(body.comments).toEqual([]);
  });

  it('GET /cards/:id returns 404 for missing', async () => {
    const res = await app.request('/api/review-board/cards/nonexistent');
    expect(res.status).toBe(404);
  });

  it('PATCH /cards/:id/move transitions lane', async () => {
    const create = await app.request('/api/review-board/cards', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'agent-1', title: 'Move me' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { card: created } = await create.json();

    const res = await app.request(`/api/review-board/cards/${created.id}/move`, {
      method: 'PATCH',
      body: JSON.stringify({ lane: 'approved', reviewedBy: 'boss', note: 'LGTM' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.card.lane).toBe('approved');
    expect(body.card.reviewedBy).toBe('boss');
  });

  it('PATCH /cards/:id/move returns 404 for missing', async () => {
    const res = await app.request('/api/review-board/cards/nonexistent/move', {
      method: 'PATCH',
      body: JSON.stringify({ lane: 'approved' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(404);
  });

  it('PATCH /cards/:id/move rejects invalid lane', async () => {
    const create = await app.request('/api/review-board/cards', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'agent-1', title: 'Bad move' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { card: created } = await create.json();

    const res = await app.request(`/api/review-board/cards/${created.id}/move`, {
      method: 'PATCH',
      body: JSON.stringify({ lane: 'invalid' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(400);
  });

  it('DELETE /cards/:id deletes a card', async () => {
    const create = await app.request('/api/review-board/cards', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'agent-1', title: 'Delete me' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { card: created } = await create.json();

    const res = await app.request(`/api/review-board/cards/${created.id}`, { method: 'DELETE' });
    expect(res.status).toBe(200);
    expect((await res.json()).success).toBe(true);
  });

  it('DELETE /cards/:id returns 404 for missing', async () => {
    const res = await app.request('/api/review-board/cards/nonexistent', { method: 'DELETE' });
    expect(res.status).toBe(404);
  });

  it('POST /cards/:id/comments adds a comment', async () => {
    const create = await app.request('/api/review-board/cards', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'agent-1', title: 'Commentable' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { card: created } = await create.json();

    const res = await app.request(`/api/review-board/cards/${created.id}/comments`, {
      method: 'POST',
      body: JSON.stringify({ author: 'boss', text: 'Look at this' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.comment.text).toBe('Look at this');
  });

  it('POST /cards/:id/comments returns 404 for missing card', async () => {
    const res = await app.request('/api/review-board/cards/nonexistent/comments', {
      method: 'POST',
      body: JSON.stringify({ author: 'boss', text: 'Hi' }),
      headers: { 'Content-Type': 'application/json' },
    });
    expect(res.status).toBe(404);
  });

  it('GET /cards/:id/comments returns comments list', async () => {
    const create = await app.request('/api/review-board/cards', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'agent-1', title: 'With comments' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { card: created } = await create.json();

    await app.request(`/api/review-board/cards/${created.id}/comments`, {
      method: 'POST',
      body: JSON.stringify({ author: 'boss', text: 'First' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const res = await app.request(`/api/review-board/cards/${created.id}/comments`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.comments).toHaveLength(1);
    expect(body.total).toBe(1);
  });

  it('GET /stats returns lane counts', async () => {
    await app.request('/api/review-board/cards', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'agent-1', title: 'One' }),
      headers: { 'Content-Type': 'application/json' },
    });
    await app.request('/api/review-board/cards', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'agent-1', title: 'Two' }),
      headers: { 'Content-Type': 'application/json' },
    });

    const res = await app.request('/api/review-board/stats');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.toReview).toBe(2);
    expect(body.total).toBe(2);
  });

  it('GET /cards?lane=approved filters correctly', async () => {
    const create = await app.request('/api/review-board/cards', {
      method: 'POST',
      body: JSON.stringify({ agentId: 'agent-1', title: 'Approved one' }),
      headers: { 'Content-Type': 'application/json' },
    });
    const { card } = await create.json();
    await app.request(`/api/review-board/cards/${card.id}/move`, {
      method: 'PATCH',
      body: JSON.stringify({ lane: 'approved' }),
      headers: { 'Content-Type': 'application/json' },
    });

    const res = await app.request('/api/review-board/cards?lane=approved');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.cards).toHaveLength(1);
    expect(body.cards[0].lane).toBe('approved');
  });
});
