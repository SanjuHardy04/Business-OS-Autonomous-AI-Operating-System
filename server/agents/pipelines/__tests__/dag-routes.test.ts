import { describe, test, expect, beforeEach } from 'bun:test'
import { Hono } from 'hono'
import dagRoutes from '../dag-routes'

function createApp() {
  const app = new Hono()
  app.route('/api/pipelines/dag', dagRoutes)
  return app
}

describe('DAG Routes', () => {
  let app: Hono

  beforeEach(() => {
    app = createApp()
  })

  test('GET / returns empty list initially', async () => {
    const res = await app.request('/api/pipelines/dag')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.dags).toEqual([])
    expect(body.total).toBe(0)
  })

  test('POST / creates a DAG', async () => {
    const res = await app.request('/api/pipelines/dag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'test-dag',
        nodes: [{ id: 'a', type: 'task' }],
      }),
    })
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.id).toBe('test-dag')
  })

  test('POST / rejects DAG with missing fields', async () => {
    const res = await app.request('/api/pipelines/dag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    expect(res.status).toBe(400)
  })

  test('POST / rejects duplicate DAG', async () => {
    await app.request('/api/pipelines/dag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'dup',
        nodes: [{ id: 'a', type: 'task' }],
      }),
    })
    const res = await app.request('/api/pipelines/dag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'dup',
        nodes: [{ id: 'b', type: 'task' }],
      }),
    })
    expect(res.status).toBe(409)
  })

  test('GET /:id returns DAG by id', async () => {
    await app.request('/api/pipelines/dag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'my-dag',
        nodes: [{ id: 'a', type: 'task' }],
      }),
    })
    const res = await app.request('/api/pipelines/dag/my-dag')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.id).toBe('my-dag')
  })

  test('GET /:id returns 404 for unknown', async () => {
    const res = await app.request('/api/pipelines/dag/nonexistent')
    expect(res.status).toBe(404)
  })

  test('PUT /:id updates a DAG', async () => {
    await app.request('/api/pipelines/dag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'upd',
        nodes: [{ id: 'a', type: 'task' }],
      }),
    })
    const res = await app.request('/api/pipelines/dag/upd', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'updated' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.label).toBe('updated')
  })

  test('DELETE /:id removes a DAG', async () => {
    await app.request('/api/pipelines/dag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'del', nodes: [{ id: 'a', type: 'task' }] }),
    })
    const res = await app.request('/api/pipelines/dag/del', { method: 'DELETE' })
    expect(res.status).toBe(200)
    expect((await res.json()).success).toBe(true)

    const getRes = await app.request('/api/pipelines/dag/del')
    expect(getRes.status).toBe(404)
  })

  test('DELETE /:id returns 404 for unknown', async () => {
    const res = await app.request('/api/pipelines/dag/nope', {
      method: 'DELETE',
    })
    expect(res.status).toBe(404)
  })

  test('POST /:id/execute returns 400 if no tasks registered', async () => {
    await app.request('/api/pipelines/dag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'no-tasks', nodes: [{ id: 'a', type: 'task' }] }),
    })
    const res = await app.request('/api/pipelines/dag/no-tasks/execute', {
      method: 'POST',
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toContain('No tasks registered')
  })

  test('POST /:id/execute runs DAG with registered tasks', async () => {
    await app.request('/api/pipelines/dag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'ex', nodes: [{ id: 'a', type: 'task' }] }),
    })
    await app.request('/api/pipelines/dag/ex/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodeId: 'a' }),
    })
    const res = await app.request('/api/pipelines/dag/ex/execute', {
      method: 'POST',
    })
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.status).toBe('completed')
  })

  // ── Run management ──

  test('GET /runs/:runId returns execution status', async () => {
    await app.request('/api/pipelines/dag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: 'run-dag', nodes: [{ id: 'a', type: 'task' }] }),
    })
    await app.request('/api/pipelines/dag/run-dag/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodeId: 'a' }),
    })
    const execRes = await app.request(
      '/api/pipelines/dag/run-dag/execute',
      { method: 'POST' },
    )
    const exec = await execRes.json()
    const res = await app.request(`/api/pipelines/dag/runs/${exec.runId}`)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.runId).toBe(exec.runId)
  })

  test('GET /runs/:runId returns 404 for unknown', async () => {
    const res = await app.request('/api/pipelines/dag/runs/nonexistent')
    expect(res.status).toBe(404)
  })

  test('POST /runs/:runId/cancel returns 409 for completed execution', async () => {
    await app.request('/api/pipelines/dag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'cancel-dag',
        nodes: [{ id: 'a', type: 'task' }],
      }),
    })
    await app.request('/api/pipelines/dag/cancel-dag/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodeId: 'a' }),
    })
    const execRes = await app.request(
      '/api/pipelines/dag/cancel-dag/execute',
      { method: 'POST' },
    )
    const exec = await execRes.json()

    const res = await app.request(
      `/api/pipelines/dag/runs/${exec.runId}/cancel`,
      { method: 'POST' },
    )
    expect(res.status).toBe(409)
    const body = await res.json()
    expect(body.error).toContain('not running')
  })

  // ── Triggers ──

  test('GET /triggers returns empty list initially', async () => {
    const res = await app.request('/api/pipelines/dag/triggers')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.triggers).toEqual([])
  })

  test('POST /triggers creates a trigger', async () => {
    const res = await app.request('/api/pipelines/dag/triggers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        triggerId: 't1',
        workflowId: 'wf1',
        eventPattern: 'order.created',
      }),
    })
    expect(res.status).toBe(201)
  })

  test('POST /triggers rejects missing fields', async () => {
    const res = await app.request('/api/pipelines/dag/triggers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ triggerId: 't1' }),
    })
    expect(res.status).toBe(400)
  })

  test('POST /triggers rejects duplicate triggerId', async () => {
    await app.request('/api/pipelines/dag/triggers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        triggerId: 'dup',
        workflowId: 'wf1',
        eventPattern: 'test',
      }),
    })
    const res = await app.request('/api/pipelines/dag/triggers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        triggerId: 'dup',
        workflowId: 'wf2',
        eventPattern: 'other',
      }),
    })
    expect(res.status).toBe(409)
  })

  test('DELETE /triggers/:triggerId removes a trigger', async () => {
    await app.request('/api/pipelines/dag/triggers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        triggerId: 'del-t',
        workflowId: 'wf1',
        eventPattern: 'test',
      }),
    })
    const res = await app.request('/api/pipelines/dag/triggers/del-t', {
      method: 'DELETE',
    })
    expect(res.status).toBe(200)
  })

  test('POST /triggers/match returns matching triggers', async () => {
    await app.request('/api/pipelines/dag/triggers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        triggerId: 'match-t',
        workflowId: 'wf1',
        eventPattern: 'completed',
      }),
    })
    const res = await app.request('/api/pipelines/dag/triggers/match', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: { status: 'completed', id: 1 } }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.matches.length).toBe(1)
    expect(body.matches[0].triggerId).toBe('match-t')
  })
})
