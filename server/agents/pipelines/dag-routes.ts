import { Hono } from 'hono'
import {
  validateDag,
  executeDag,
  backfillDag,
  TriggerRegistry,
  DAGError,
  createTaskAdapter,
  type DAGDefinition,
  type DAGExecution,
  type DAGTask,
  type DAGTrigger,
} from './dag-engine'

interface DagStore {
  definitions: Map<string, DAGDefinition>
  executions: Map<string, DAGExecution>
  tasks: Map<string, Map<string, DAGTask>>
}

const store: DagStore = {
  definitions: new Map(),
  executions: new Map(),
  tasks: new Map(),
}

const triggerRegistry = new TriggerRegistry()
let runCounter = 0

const app = new Hono()

// ── DAG CRUD (list + create) — static only ──

app.get('/', (c) => {
  const defs = Array.from(store.definitions.values())
  return c.json({ dags: defs, total: defs.length })
})

app.post('/', async (c) => {
  const body = await c.req.json<any>().catch(() => null)
  if (!body || !body.id || !body.nodes) {
    return c.json({ error: 'id and nodes are required' }, 400)
  }
  if (store.definitions.has(body.id)) {
    return c.json({ error: `DAG "${body.id}" already exists` }, 409)
  }
  try {
    const dag: DAGDefinition = {
      id: body.id,
      label: body.label,
      nodes: body.nodes,
      edges: body.edges || [],
      maxConcurrency: body.maxConcurrency,
      timeout: body.timeout,
    }
    validateDag(dag)
    store.definitions.set(dag.id, dag)
    return c.json(dag, 201)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return c.json({ error: msg }, 400)
  }
})

// ── Triggers (static paths before /:id) ──

app.get('/triggers', (c) => {
  const triggers = triggerRegistry.list()
  return c.json({ triggers, total: triggers.length })
})

app.post('/triggers', async (c) => {
  const body = await c.req.json<any>().catch(() => null)
  if (!body || !body.triggerId || !body.workflowId || !body.eventPattern) {
    return c.json(
      { error: 'triggerId, workflowId, and eventPattern are required' },
      400,
    )
  }
  try {
    triggerRegistry.register({
      triggerId: body.triggerId,
      workflowId: body.workflowId,
      eventPattern: body.eventPattern,
      filter: body.filter,
    })
    return c.json({ success: true }, 201)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return c.json({ error: msg }, 409)
  }
})

app.post('/triggers/match', async (c) => {
  const body = await c.req.json<any>().catch(() => null)
  if (!body || !body.event) {
    return c.json({ error: 'event is required' }, 400)
  }
  const matches = triggerRegistry.match(body.event)
  return c.json({ matches, total: matches.length })
})

app.delete('/triggers/:triggerId', (c) => {
  const ok = triggerRegistry.unregister(c.req.param('triggerId'))
  if (!ok) return c.json({ error: 'Trigger not found' }, 404)
  return c.json({ success: true })
})

// ── Run management (static paths before /:id) ──

app.get('/runs/:runId', (c) => {
  const execution = store.executions.get(c.req.param('runId'))
  if (!execution) return c.json({ error: 'Execution not found' }, 404)
  return c.json(execution)
})

app.post('/runs/:runId/cancel', (c) => {
  const execution = store.executions.get(c.req.param('runId'))
  if (!execution) return c.json({ error: 'Execution not found' }, 404)
  if (execution.status !== 'running') {
    return c.json({ error: 'Execution is not running' }, 409)
  }
  execution.status = 'cancelled'
  execution.completedAt = Date.now()
  return c.json(execution)
})

app.post('/runs/:runId/backfill', async (c) => {
  const execution = store.executions.get(c.req.param('runId'))
  if (!execution) return c.json({ error: 'Execution not found' }, 404)

  const dag = store.definitions.get(execution.workflowId)
  if (!dag) return c.json({ error: 'Original DAG definition not found' }, 404)

  const body = await c.req.json<any>().catch(() => null)
  const rerunAll = body?.rerunAll === true
  const context = body?.context || undefined

  const taskMap = store.tasks.get(dag.id)
  if (!taskMap || taskMap.size === 0) {
    return c.json(
      { error: 'No tasks registered for this DAG. Register tasks via POST /:id/tasks first.' },
      400,
    )
  }

  try {
    const result = await backfillDag(dag, execution, taskMap, context, rerunAll)
    store.executions.set(result.runId, result)
    return c.json(result, 201)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return c.json({ error: msg }, 500)
  }
})

// ── DAG by ID (parameterized — must come after static paths) ──

app.get('/:id', (c) => {
  const dag = store.definitions.get(c.req.param('id'))
  if (!dag) return c.json({ error: 'DAG not found' }, 404)
  return c.json(dag)
})

app.put('/:id', async (c) => {
  const dag = store.definitions.get(c.req.param('id'))
  if (!dag) return c.json({ error: 'DAG not found' }, 404)

  const body = await c.req.json<any>().catch(() => null)
  if (!body) return c.json({ error: 'Invalid request body' }, 400)

  try {
    const updated: DAGDefinition = {
      id: dag.id,
      label: body.label ?? dag.label,
      nodes: body.nodes ?? dag.nodes,
      edges: body.edges ?? dag.edges,
      maxConcurrency: body.maxConcurrency ?? dag.maxConcurrency,
      timeout: body.timeout ?? dag.timeout,
    }
    validateDag(updated)
    store.definitions.set(updated.id, updated)
    return c.json(updated)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return c.json({ error: msg }, 400)
  }
})

app.delete('/:id', (c) => {
  const ok = store.definitions.delete(c.req.param('id'))
  if (!ok) return c.json({ error: 'DAG not found' }, 404)
  store.tasks.delete(c.req.param('id'))
  return c.json({ success: true })
})

// ── Tasks ──

app.post('/:id/tasks', async (c) => {
  const dag = store.definitions.get(c.req.param('id'))
  if (!dag) return c.json({ error: 'DAG not found' }, 404)

  const body = await c.req.json<any>().catch(() => null)
  if (!body || !body.nodeId) {
    return c.json({ error: 'nodeId is required' }, 400)
  }

  const nodeExists = dag.nodes.some((n) => n.id === body.nodeId)
  if (!nodeExists) {
    return c.json({ error: `Node "${body.nodeId}" not found in DAG` }, 400)
  }

  if (!store.tasks.has(dag.id)) {
    store.tasks.set(dag.id, new Map())
  }
  const taskMap = store.tasks.get(dag.id)!

  if (body.url) {
    const adapter = createTaskAdapter(async (input, ctx, signal) => {
      const result = await fetch(body.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input, context: ctx }),
        signal,
      })
      return result.json()
    })
    taskMap.set(body.nodeId, adapter.execute)
  } else {
    // passthrough task — returns input unchanged
    taskMap.set(body.nodeId, async (input) => input)
  }

  return c.json({ success: true, nodeId: body.nodeId })
})

// ── Execution ──

app.post('/:id/execute', async (c) => {
  const dag = store.definitions.get(c.req.param('id'))
  if (!dag) return c.json({ error: 'DAG not found' }, 404)

  const body = await c.req.json<any>().catch(() => null)
  const context = body?.context || {}

  const taskMap = store.tasks.get(dag.id)
  if (!taskMap || taskMap.size === 0) {
    return c.json(
      { error: 'No tasks registered for this DAG. Register tasks via POST /:id/tasks first.' },
      400,
    )
  }

  try {
    const result = await executeDag(dag, taskMap, context)
    store.executions.set(result.runId, result)
    return c.json(result, 201)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return c.json({ error: msg }, 500)
  }
})

export default app
