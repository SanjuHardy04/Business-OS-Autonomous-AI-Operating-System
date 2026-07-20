import { Hono } from 'hono'
import { workflowStore } from '../agents/workflow-composer/workflow-store'
import { executeDag, validateDag, type DAGTask } from '../agents/pipelines/dag-engine'
import type { CreateWorkflowInput, UpdateWorkflowInput } from '../agents/workflow-composer/workflow-types'

const app = new Hono()

const executions: Map<string, unknown> = new Map()

app.get('/', (c) => {
  const workflows = workflowStore.list()
  return c.json({ workflows, total: workflows.length })
})

app.post('/', async (c) => {
  const body = await c.req.json<CreateWorkflowInput>().catch(() => null)
  if (!body || !body.name || !body.definition) {
    return c.json({ error: 'name and definition are required' }, 400)
  }
  try {
    const workflow = workflowStore.create(body)
    return c.json(workflow, 201)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return c.json({ error: msg }, 400)
  }
})

app.get('/nodes', (c) => {
  const nodes = workflowStore.getAvailableNodeTypes()
  return c.json({ nodes, total: nodes.length })
})

app.get('/:id', (c) => {
  const workflow = workflowStore.get(c.req.param('id'))
  if (!workflow) return c.json({ error: 'Workflow not found' }, 404)
  return c.json(workflow)
})

app.put('/:id', async (c) => {
  const workflow = workflowStore.get(c.req.param('id'))
  if (!workflow) return c.json({ error: 'Workflow not found' }, 404)

  const body = await c.req.json<UpdateWorkflowInput>().catch(() => null)
  if (!body) return c.json({ error: 'Invalid request body' }, 400)

  try {
    const updated = workflowStore.update(c.req.param('id'), body)
    return c.json(updated)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return c.json({ error: msg }, 400)
  }
})

app.delete('/:id', (c) => {
  const ok = workflowStore.delete(c.req.param('id'))
  if (!ok) return c.json({ error: 'Workflow not found' }, 404)
  return c.json({ success: true })
})

app.post('/:id/execute', async (c) => {
  const workflow = workflowStore.get(c.req.param('id'))
  if (!workflow) return c.json({ error: 'Workflow not found' }, 404)

  if (workflow.definition.nodes.length === 0) {
    return c.json({ error: 'Workflow has no nodes' }, 400)
  }

  try {
    validateDag(workflow.definition)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return c.json({ error: `Invalid DAG: ${msg}` }, 400)
  }

  type ExecBody = { context?: Record<string, unknown> }
  const body = await c.req.json<ExecBody>().catch(() => null)
  const context = (body as ExecBody | null)?.context ?? {}

  const tasks = new Map<string, DAGTask>()
  for (const node of workflow.definition.nodes) {
    if (node.type === 'task') {
      tasks.set(
        node.id,
        async (input: unknown, _ctx: Record<string, unknown>, _signal?: AbortSignal) => {
          const agentId = (node.task?.agentId as string) || 'default'
          return {
            nodeId: node.id,
            agentId,
            input,
            output: `Executed node "${node.label || node.id}" with agent "${agentId}"`,
            timestamp: Date.now(),
          }
        },
      )
    }
  }

  try {
    const result = await executeDag(workflow.definition, tasks, context)
    const runId = `exec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    executions.set(runId, result)
    return c.json({ runId, execution: result }, 201)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return c.json({ error: msg }, 500)
  }
})

app.get('/:id/executions', (c) => {
  const workflow = workflowStore.get(c.req.param('id'))
  if (!workflow) return c.json({ error: 'Workflow not found' }, 404)

  const workflowExecutions = Array.from(executions.entries())
    .filter(([, exec]) => {
      const e = exec as { workflowId?: string }
      return e.workflowId === workflow.id
    })
    .map(([runId, exec]) => ({ runId, execution: exec }))

  return c.json({ executions: workflowExecutions, total: workflowExecutions.length })
})

export default app
