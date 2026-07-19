export type TaskType = 'task' | 'subflow' | 'switch'

export type BackoffType = 'fixed' | 'exponential' | 'linear'

export type FailureStrategy = 'fail' | 'skip' | 'retry'

export type ExecutionStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'

export interface RetryPolicy {
  maxAttempts: number
  backoff: BackoffType
  delay: number
}

export interface SwitchCase {
  expression: string
  target: string
}

export interface DAGNode {
  id: string
  label?: string
  type: TaskType
  task?: Record<string, unknown>
  subflow?: string
  conditions?: SwitchCase[]
  retry?: RetryPolicy
  timeout?: number
  input?: Record<string, unknown>
  onFailure?: FailureStrategy
}

export interface Edge {
  source: string
  target: string
  condition?: string
}

export interface DAGDefinition {
  id: string
  label?: string
  nodes: DAGNode[]
  edges: Edge[]
  maxConcurrency?: number
  timeout?: number
}

export interface NodeExecutionState {
  nodeId: string
  status: ExecutionStatus
  attempts: number
  result?: unknown
  error?: string
  startedAt?: number
  completedAt?: number
}

export interface DAGExecution {
  workflowId: string
  runId: string
  status: ExecutionStatus
  nodeStates: Record<string, NodeExecutionState>
  context: Record<string, unknown>
  startedAt?: number
  completedAt?: number
  error?: string
  backfilledFrom?: string
}

export interface DAGTrigger {
  triggerId: string
  workflowId: string
  eventPattern: string
  filter?: (event: Record<string, unknown>) => boolean
}

export class DAGError extends Error {
  code?: string

  constructor(message: string, code?: string) {
    super(message)
    this.name = 'DAGError'
    this.code = code
  }
}

export type DAGTask = (
  input: unknown,
  context: Record<string, unknown>,
  signal?: AbortSignal,
) => Promise<unknown>

let runCounter = 0

function generateRunId(): string {
  runCounter++
  return `run_${Date.now()}_${runCounter}`
}

export function validateDag(definition: DAGDefinition): void {
  const { nodes, edges, maxConcurrency, timeout } = definition

  if (!nodes || nodes.length === 0) {
    throw new DAGError('DAG must have at least one node', 'EMPTY_DAG')
  }

  const nodeIds = new Set<string>()
  for (const node of nodes) {
    if (nodeIds.has(node.id)) {
      throw new DAGError(`Duplicate node id: ${node.id}`, 'DUPLICATE_NODE')
    }
    nodeIds.add(node.id)
  }

  for (const edge of edges) {
    if (!nodeIds.has(edge.source)) {
      throw new DAGError(
        `Edge source "${edge.source}" not found in nodes`,
        'INVALID_EDGE_SOURCE',
      )
    }
    if (!nodeIds.has(edge.target)) {
      throw new DAGError(
        `Edge target "${edge.target}" not found in nodes`,
        'INVALID_EDGE_TARGET',
      )
    }
  }

  const edgeSet = new Set<string>()
  for (const edge of edges) {
    const key = `${edge.source}->${edge.target}`
    if (edgeSet.has(key)) {
      throw new DAGError(`Duplicate edge: ${key}`, 'DUPLICATE_EDGE')
    }
    edgeSet.add(key)
  }

  const adjacency = new Map<string, string[]>()
  for (const id of nodeIds) {
    adjacency.set(id, [])
  }
  for (const edge of edges) {
    adjacency.get(edge.source)!.push(edge.target)
  }

  const visited = new Set<string>()
  const inStack = new Set<string>()

  function dfs(nodeId: string): void {
    visited.add(nodeId)
    inStack.add(nodeId)
    for (const neighbor of adjacency.get(nodeId)!) {
      if (inStack.has(neighbor)) {
        throw new DAGError(
          `Cycle detected: ${nodeId} -> ${neighbor}`,
          'CYCLE_DETECTED',
        )
      }
      if (!visited.has(neighbor)) {
        dfs(neighbor)
      }
    }
    inStack.delete(nodeId)
  }

  for (const id of nodeIds) {
    if (!visited.has(id)) {
      dfs(id)
    }
  }

  const hasRoot = nodes.some(
    (n) => !edges.some((e) => e.target === n.id),
  )
  if (!hasRoot) {
    throw new DAGError(
      'DAG has no root node (every node has an incoming edge)',
      'NO_ROOT',
    )
  }

  if (maxConcurrency !== undefined && maxConcurrency < 1) {
    throw new DAGError(
      'maxConcurrency must be >= 1',
      'INVALID_MAX_CONCURRENCY',
    )
  }

  if (timeout !== undefined && timeout < 0) {
    throw new DAGError(
      'timeout must be >= 0',
      'INVALID_TIMEOUT',
    )
  }

  for (const node of nodes) {
    if (node.timeout !== undefined && node.timeout < 0) {
      throw new DAGError(
        `Node "${node.id}" has negative timeout`,
        'INVALID_NODE_TIMEOUT',
      )
    }
    if (node.retry) {
      if (node.retry.maxAttempts < 1) {
        throw new DAGError(
          `Node "${node.id}" retry.maxAttempts must be >= 1`,
          'INVALID_RETRY_ATTEMPTS',
        )
      }
      if (node.retry.delay < 0) {
        throw new DAGError(
          `Node "${node.id}" retry.delay must be >= 0`,
          'INVALID_RETRY_DELAY',
        )
      }
    }
  }
}

export function topologicalSort(definition: DAGDefinition): string[][] {
  validateDag(definition)

  const { nodes, edges } = definition
  const nodeIds = new Set(nodes.map((n) => n.id))

  const inDegree = new Map<string, number>()
  const adjacency = new Map<string, string[]>()
  for (const id of nodeIds) {
    inDegree.set(id, 0)
    adjacency.set(id, [])
  }
  for (const edge of edges) {
    adjacency.get(edge.source)!.push(edge.target)
    inDegree.set(edge.target, (inDegree.get(edge.target) || 0) + 1)
  }

  const layers: string[][] = []
  let queue: string[] = []
  for (const [id, degree] of inDegree) {
    if (degree === 0) {
      queue.push(id)
    }
  }

  let processed = 0
  while (queue.length > 0) {
    layers.push([...queue])
    processed += queue.length

    const nextQueue: string[] = []
    for (const nodeId of queue) {
      for (const neighbor of adjacency.get(nodeId)!) {
        const newDegree = inDegree.get(neighbor)! - 1
        inDegree.set(neighbor, newDegree)
        if (newDegree === 0) {
          nextQueue.push(neighbor)
        }
      }
    }
    queue = nextQueue
  }

  if (processed !== nodeIds.size) {
    throw new DAGError(
      'Graph contains a cycle (topological sort incomplete)',
      'CYCLE_IN_SORT',
    )
  }

  return layers
}

function computeBackoff(policy: RetryPolicy, attempt: number): number {
  switch (policy.backoff) {
    case 'fixed':
      return policy.delay
    case 'linear':
      return policy.delay * attempt
    case 'exponential':
      return policy.delay * Math.pow(2, attempt - 1)
    default:
      return policy.delay
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function executeNode(
  node: DAGNode,
  context: Record<string, unknown>,
  tasks: Map<string, DAGTask>,
  signal?: AbortSignal,
): Promise<NodeExecutionState> {
  const state: NodeExecutionState = {
    nodeId: node.id,
    status: 'pending',
    attempts: 0,
    startedAt: Date.now(),
  }

  if (signal?.aborted) {
    state.status = 'cancelled'
    state.error = 'Cancelled before execution'
    state.completedAt = Date.now()
    return state
  }

  const maxAttempts = node.retry?.maxAttempts ?? 1
  let lastError: unknown

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (signal?.aborted) {
      state.status = 'cancelled'
      state.error = 'Cancelled during retry'
      state.completedAt = Date.now()
      return state
    }

    state.attempts = attempt
    state.status = 'running'

    try {
      if (node.timeout !== undefined && node.timeout > 0) {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error(`Node "${node.id}" timed out after ${node.timeout}ms`)),
            node.timeout,
          ),
        )
        const task = tasks.get(node.id)
        if (!task) {
          throw new Error(`No task registered for node "${node.id}"`)
        }
        const result = await Promise.race([
          task(node.input || {}, context, signal),
          timeoutPromise,
        ])
        state.result = result
      } else {
        const task = tasks.get(node.id)
        if (!task) {
          throw new Error(`No task registered for node "${node.id}"`)
        }
        const result = await task(node.input || {}, context, signal)
        state.result = result
      }

      state.status = 'completed'
      state.completedAt = Date.now()
      return state
    } catch (err) {
      lastError = err
      if (attempt < maxAttempts) {
        const waitMs = computeBackoff(
          node.retry || { maxAttempts: 1, backoff: 'fixed', delay: 100 },
          attempt,
        )
        await delay(waitMs)
      }
    }
  }

  state.status = 'failed'
  state.error = lastError instanceof Error ? lastError.message : String(lastError)
  state.completedAt = Date.now()
  return state
}

export async function executeDag(
  definition: DAGDefinition,
  tasks: Map<string, DAGTask>,
  context: Record<string, unknown> = {},
  signal?: AbortSignal,
): Promise<DAGExecution> {
  const layers = topologicalSort(definition)
  const nodeMap = new Map(definition.nodes.map((n) => [n.id, n]))

  const execution: DAGExecution = {
    workflowId: definition.id,
    runId: generateRunId(),
    status: 'running',
    nodeStates: {},
    context: { ...context },
    startedAt: Date.now(),
  }

  for (const node of definition.nodes) {
    execution.nodeStates[node.id] = {
      nodeId: node.id,
      status: 'pending',
      attempts: 0,
    }
  }

  try {
    for (const layer of layers) {
      if (signal?.aborted) {
        execution.status = 'cancelled'
        execution.completedAt = Date.now()
        return execution
      }

      const maxConcurrent =
        definition.maxConcurrency ?? layer.length

      const layerNodes = [...layer]
      const results: NodeExecutionState[] = []

      while (layerNodes.length > 0) {
        const batch = layerNodes.splice(0, maxConcurrent)
        const batchResults = await Promise.all(
          batch.map((nodeId) => {
            const node = nodeMap.get(nodeId)!
            return executeNode(node, execution.context, tasks, signal)
          }),
        )
        results.push(...batchResults)
      }

      for (const state of results) {
        execution.nodeStates[state.nodeId] = state
        if (
          state.status === 'completed' &&
          state.result !== undefined
        ) {
          execution.context[`${state.nodeId}_output`] = state.result
        }
      }

      const failedNodes = results.filter(
        (s) => s.status === 'failed',
      )
      for (const failed of failedNodes) {
        const node = nodeMap.get(failed.nodeId)!
        if (node.onFailure === 'fail' || !node.onFailure) {
          execution.status = 'failed'
          execution.error = `Node "${failed.nodeId}" failed: ${failed.error}`
          execution.completedAt = Date.now()
          return execution
        }
      }

      if (definition.timeout !== undefined && definition.timeout > 0) {
        const elapsed = Date.now() - execution.startedAt!
        if (elapsed > definition.timeout) {
          execution.status = 'failed'
          execution.error = `Workflow timed out after ${definition.timeout}ms`
          execution.completedAt = Date.now()
          return execution
        }
      }
    }

    execution.status = 'completed'
    execution.completedAt = Date.now()
  } catch (err) {
    execution.status = 'failed'
    execution.error = err instanceof Error ? err.message : String(err)
    execution.completedAt = Date.now()
  }

  return execution
}

export async function backfillDag(
  definition: DAGDefinition,
  previousRun: DAGExecution,
  tasks: Map<string, DAGTask>,
  context?: Record<string, unknown>,
  rerunAll?: boolean,
): Promise<DAGExecution> {
  const layers = topologicalSort(definition)
  const nodeMap = new Map(definition.nodes.map((n) => [n.id, n]))

  const execution: DAGExecution = {
    workflowId: definition.id,
    runId: generateRunId(),
    status: 'running',
    nodeStates: {},
    context: context ? { ...context } : { ...previousRun.context },
    startedAt: Date.now(),
    backfilledFrom: previousRun.runId,
  }

  for (const node of definition.nodes) {
    const prevState = previousRun.nodeStates[node.id]
    if (
      !rerunAll &&
      prevState &&
      prevState.status === 'completed'
    ) {
      execution.nodeStates[node.id] = {
        nodeId: node.id,
        status: 'completed',
        attempts: 0,
        result: prevState.result,
        startedAt: prevState.startedAt,
        completedAt: prevState.completedAt,
      }
      if (prevState.result !== undefined) {
        execution.context[`${node.id}_output`] = prevState.result
      }
      continue
    }

    execution.nodeStates[node.id] = {
      nodeId: node.id,
      status: 'pending',
      attempts: 0,
    }
  }

  try {
    for (const layer of layers) {
      const maxConcurrent =
        definition.maxConcurrency ?? layer.length
      const layerNodes = [...layer]
      const results: NodeExecutionState[] = []

      while (layerNodes.length > 0) {
        const batch = layerNodes.splice(0, maxConcurrent)
        const batchResults = await Promise.all(
          batch.map((nodeId) => {
            const currentState = execution.nodeStates[nodeId]
            if (currentState.status === 'completed') {
              return currentState
            }
            const node = nodeMap.get(nodeId)!
            return executeNode(node, execution.context, tasks)
          }),
        )
        results.push(...batchResults)
      }

      for (const state of results) {
        execution.nodeStates[state.nodeId] = state
        if (
          state.status === 'completed' &&
          state.result !== undefined
        ) {
          execution.context[`${state.nodeId}_output`] = state.result
        }
      }

      const failedNodes = results.filter(
        (s) => s.status === 'failed',
      )
      for (const failed of failedNodes) {
        const node = nodeMap.get(failed.nodeId)!
        if (node.onFailure === 'fail' || !node.onFailure) {
          execution.status = 'failed'
          execution.error = `Node "${failed.nodeId}" failed during backfill: ${failed.error}`
          execution.completedAt = Date.now()
          return execution
        }
      }
    }

    execution.status = 'completed'
    execution.completedAt = Date.now()
  } catch (err) {
    execution.status = 'failed'
    execution.error = err instanceof Error ? err.message : String(err)
    execution.completedAt = Date.now()
  }

  return execution
}

export function createTaskAdapter(
  fn: DAGTask,
): { execute: DAGTask } {
  return {
    execute: fn,
  }
}

export class TriggerRegistry {
  private triggers: Map<string, DAGTrigger> = new Map()

  register(trigger: DAGTrigger): void {
    if (this.triggers.has(trigger.triggerId)) {
      throw new DAGError(
        `Trigger "${trigger.triggerId}" already registered`,
        'DUPLICATE_TRIGGER',
      )
    }
    this.triggers.set(trigger.triggerId, trigger)
  }

  unregister(triggerId: string): boolean {
    return this.triggers.delete(triggerId)
  }

  get(triggerId: string): DAGTrigger | undefined {
    return this.triggers.get(triggerId)
  }

  list(): DAGTrigger[] {
    return Array.from(this.triggers.values())
  }

  match(
    event: Record<string, unknown>,
  ): DAGTrigger[] {
    const eventStr = JSON.stringify(event)
    const matches: DAGTrigger[] = []

    for (const trigger of this.triggers.values()) {
      let patternMatch = false
      try {
        patternMatch = eventStr.includes(trigger.eventPattern)
      } catch {
        continue
      }

      if (!patternMatch) continue

      if (trigger.filter) {
        try {
          const result = trigger.filter(event)
          if (!result) continue
        } catch {
          continue
        }
      }

      matches.push(trigger)
    }

    return matches
  }

  clear(): void {
    this.triggers.clear()
  }
}
