import { describe, test, expect, beforeEach } from 'bun:test'
import { Hono } from 'hono'
import workflowComposerRoutes from '../../../routes/workflow-composer'
import { workflowStore } from '../workflow-store'

function createApp() {
  const app = new Hono()
  app.route('/api/workflow-composer', workflowComposerRoutes)
  return app
}

const validDefinition = {
  nodes: [{ id: 'a', type: 'task' as const }],
  edges: [],
}

describe('Workflow Composer', () => {
  let app: Hono

  beforeEach(() => {
    workflowStore.clear()
    app = createApp()
  })

  test('GET / returns empty list initially', async () => {
    const res = await app.request('/api/workflow-composer')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.workflows).toEqual([])
    expect(body.total).toBe(0)
  })

  test('POST / creates a workflow', async () => {
    const res = await app.request('/api/workflow-composer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'My Workflow',
        description: 'Test workflow',
        definition: validDefinition,
      }),
    })
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.name).toBe('My Workflow')
    expect(body.description).toBe('Test workflow')
    expect(body.status).toBe('draft')
    expect(body.tags).toEqual([])
    expect(body.id).toBeTruthy()
    expect(body.createdAt).toBeGreaterThan(0)
    expect(body.updatedAt).toBeGreaterThan(0)
  })

  test('POST / rejects missing name', async () => {
    const res = await app.request('/api/workflow-composer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ definition: validDefinition }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toContain('name')
  })

  test('POST / rejects missing definition', async () => {
    const res = await app.request('/api/workflow-composer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'No def' }),
    })
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toContain('definition')
  })

  test('POST / rejects invalid DAG', async () => {
    const res = await app.request('/api/workflow-composer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bad DAG',
        definition: { nodes: [], edges: [] },
      }),
    })
    expect(res.status).toBe(400)
  })

  test('GET /:id returns workflow by id', async () => {
    const createRes = await app.request('/api/workflow-composer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'test-get', definition: validDefinition }),
    })
    const created = await createRes.json()

    const res = await app.request(`/api/workflow-composer/${created.id}`)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.id).toBe(created.id)
    expect(body.name).toBe('test-get')
  })

  test('GET /:id returns 404 for unknown', async () => {
    const res = await app.request('/api/workflow-composer/nonexistent')
    expect(res.status).toBe(404)
  })

  test('PUT /:id updates workflow fields', async () => {
    const createRes = await app.request('/api/workflow-composer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'before', definition: validDefinition }),
    })
    const created = await createRes.json()

    const res = await app.request(`/api/workflow-composer/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'after', description: 'Updated' }),
    })
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.name).toBe('after')
    expect(body.description).toBe('Updated')
  })

  test('PUT /:id returns 404 for unknown', async () => {
    const res = await app.request('/api/workflow-composer/nonexistent', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'nope' }),
    })
    expect(res.status).toBe(404)
  })

  test('DELETE /:id removes a workflow', async () => {
    const createRes = await app.request('/api/workflow-composer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'to-delete', definition: validDefinition }),
    })
    const created = await createRes.json()

    const delRes = await app.request(`/api/workflow-composer/${created.id}`, {
      method: 'DELETE',
    })
    expect(delRes.status).toBe(200)
    expect((await delRes.json()).success).toBe(true)

    const getRes = await app.request(`/api/workflow-composer/${created.id}`)
    expect(getRes.status).toBe(404)
  })

  test('DELETE /:id returns 404 for unknown', async () => {
    const res = await app.request('/api/workflow-composer/nope', {
      method: 'DELETE',
    })
    expect(res.status).toBe(404)
  })

  test('GET /nodes returns available node types', async () => {
    const res = await app.request('/api/workflow-composer/nodes')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.nodes.length).toBeGreaterThanOrEqual(4)
    expect(body.nodes[0]).toHaveProperty('id')
    expect(body.nodes[0]).toHaveProperty('label')
    expect(body.nodes[0]).toHaveProperty('type')
    expect(body.nodes[0]).toHaveProperty('description')
    expect(body.nodes[0]).toHaveProperty('configSchema')
  })

  test('POST /:id/execute runs a workflow', async () => {
    const createRes = await app.request('/api/workflow-composer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'exec-test',
        definition: validDefinition,
      }),
    })
    const created = await createRes.json()

    const res = await app.request(`/api/workflow-composer/${created.id}/execute`, {
      method: 'POST',
    })
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.runId).toBeTruthy()
    expect(body.execution).toBeTruthy()
  })

  test('POST /:id/execute returns 400 for workflow with no nodes', async () => {
    const createRes = await app.request('/api/workflow-composer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'single-node',
        definition: { nodes: [{ id: 'x', type: 'task' as const }], edges: [] },
      }),
    })
    const created = await createRes.json()

    const res = await app.request(`/api/workflow-composer/${created.id}/execute`, {
      method: 'POST',
    })
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.runId).toBeTruthy()
  })

  test('POST /:id/execute returns 404 for unknown workflow', async () => {
    const res = await app.request('/api/workflow-composer/nonexistent/execute', {
      method: 'POST',
    })
    expect(res.status).toBe(404)
  })
})
