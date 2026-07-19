import { describe, test, expect } from 'bun:test'
import {
  validateDag,
  topologicalSort,
  executeDag,
  backfillDag,
  createTaskAdapter,
  TriggerRegistry,
  DAGError,
  type DAGDefinition,
  type DAGTask,
  type DAGExecution,
} from '../dag-engine'

function makeTask(result: unknown, delayMs = 0): DAGTask {
  return async (input, ctx, signal) => {
    if (delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs))
    }
    if (signal?.aborted) {
      throw new Error('Aborted')
    }
    return result
  }
}

function makeFailingTask(msg = 'task failed'): DAGTask {
  return async () => {
    throw new Error(msg)
  }
}

function makeSlowTask(ms: number, result = 'slow done'): DAGTask {
  return async (_input, _ctx, signal) => {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(result), ms)
      signal?.addEventListener('abort', () => {
        clearTimeout(timer)
        reject(new Error('Aborted'))
      })
    })
  }
}

// ─── Task 1: DAG Types + Validation ────────────────────────────

describe('validateDag', () => {
  test('accepts valid DAG with single node', () => {
    const dag: DAGDefinition = {
      id: 'test',
      nodes: [{ id: 'a', type: 'task' }],
      edges: [],
    }
    expect(() => validateDag(dag)).not.toThrow()
  })

  test('accepts valid linear DAG', () => {
    const dag: DAGDefinition = {
      id: 'test',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
        { id: 'c', type: 'task' },
      ],
      edges: [
        { source: 'a', target: 'b' },
        { source: 'b', target: 'c' },
      ],
    }
    expect(() => validateDag(dag)).not.toThrow()
  })

  test('accepts fan-out DAG', () => {
    const dag: DAGDefinition = {
      id: 'test',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
        { id: 'c', type: 'task' },
      ],
      edges: [
        { source: 'a', target: 'b' },
        { source: 'a', target: 'c' },
      ],
    }
    expect(() => validateDag(dag)).not.toThrow()
  })

  test('rejects empty DAG', () => {
    const dag: DAGDefinition = {
      id: 'empty',
      nodes: [],
      edges: [],
    }
    expect(() => validateDag(dag)).toThrow(DAGError)
    expect(() => validateDag(dag)).toThrow('at least one node')
  })

  test('rejects duplicate node ids', () => {
    const dag: DAGDefinition = {
      id: 'dup',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'a', type: 'task' },
      ],
      edges: [],
    }
    expect(() => validateDag(dag)).toThrow(DAGError)
    expect(() => validateDag(dag)).toThrow('Duplicate node')
  })

  test('rejects edge with missing source', () => {
    const dag: DAGDefinition = {
      id: 'bad',
      nodes: [{ id: 'b', type: 'task' }],
      edges: [{ source: 'a', target: 'b' }],
    }
    expect(() => validateDag(dag)).toThrow(DAGError)
    expect(() => validateDag(dag)).toThrow('source')
  })

  test('rejects edge with missing target', () => {
    const dag: DAGDefinition = {
      id: 'bad',
      nodes: [{ id: 'a', type: 'task' }],
      edges: [{ source: 'a', target: 'x' }],
    }
    expect(() => validateDag(dag)).toThrow(DAGError)
    expect(() => validateDag(dag)).toThrow('target')
  })

  test('rejects duplicate edges', () => {
    const dag: DAGDefinition = {
      id: 'dup-edge',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
      ],
      edges: [
        { source: 'a', target: 'b' },
        { source: 'a', target: 'b' },
      ],
    }
    expect(() => validateDag(dag)).toThrow(DAGError)
    expect(() => validateDag(dag)).toThrow('Duplicate edge')
  })

  test('rejects cyclic DAG (direct cycle)', () => {
    const dag: DAGDefinition = {
      id: 'cycle',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
      ],
      edges: [
        { source: 'a', target: 'b' },
        { source: 'b', target: 'a' },
      ],
    }
    expect(() => validateDag(dag)).toThrow(DAGError)
    expect(() => validateDag(dag)).toThrow('Cycle')
  })

  test('rejects cyclic DAG (indirect cycle)', () => {
    const dag: DAGDefinition = {
      id: 'cycle2',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
        { id: 'c', type: 'task' },
      ],
      edges: [
        { source: 'a', target: 'b' },
        { source: 'b', target: 'c' },
        { source: 'c', target: 'a' },
      ],
    }
    expect(() => validateDag(dag)).toThrow(DAGError)
    expect(() => validateDag(dag)).toThrow('Cycle')
  })

  test('rejects DAG with no root node', () => {
    const dag: DAGDefinition = {
      id: 'noroot',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
      ],
      edges: [
        { source: 'a', target: 'b' },
        { source: 'b', target: 'a' },
      ],
    }
    expect(() => validateDag(dag)).toThrow()
  })

  test('rejects invalid maxConcurrency', () => {
    const dag: DAGDefinition = {
      id: 'bad-conc',
      nodes: [{ id: 'a', type: 'task' }],
      edges: [],
      maxConcurrency: 0,
    }
    expect(() => validateDag(dag)).toThrow(DAGError)
    expect(() => validateDag(dag)).toThrow('maxConcurrency')
  })

  test('rejects negative timeout', () => {
    const dag: DAGDefinition = {
      id: 'bad-to',
      nodes: [{ id: 'a', type: 'task' }],
      edges: [],
      timeout: -1,
    }
    expect(() => validateDag(dag)).toThrow(DAGError)
  })

  test('rejects node with negative timeout', () => {
    const dag: DAGDefinition = {
      id: 'bad-nto',
      nodes: [{ id: 'a', type: 'task', timeout: -5 }],
      edges: [],
    }
    expect(() => validateDag(dag)).toThrow(DAGError)
  })

  test('rejects node with invalid retry config', () => {
    const dag: DAGDefinition = {
      id: 'bad-retry',
      nodes: [
        {
          id: 'a',
          type: 'task',
          retry: { maxAttempts: 0, backoff: 'fixed', delay: 100 },
        },
      ],
      edges: [],
    }
    expect(() => validateDag(dag)).toThrow(DAGError)
  })
})

// ─── Task 2: Topological Sort ───────────────────────────────────

describe('topologicalSort', () => {
  test('returns single layer for no edges', () => {
    const dag: DAGDefinition = {
      id: 't',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
      ],
      edges: [],
    }
    const layers = topologicalSort(dag)
    expect(layers.length).toBe(1)
    expect(layers[0].sort()).toEqual(['a', 'b'])
  })

  test('returns correct layers for linear DAG', () => {
    const dag: DAGDefinition = {
      id: 't',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
        { id: 'c', type: 'task' },
      ],
      edges: [
        { source: 'a', target: 'b' },
        { source: 'b', target: 'c' },
      ],
    }
    const layers = topologicalSort(dag)
    expect(layers).toEqual([['a'], ['b'], ['c']])
  })

  test('fan-out: a then b,c in parallel', () => {
    const dag: DAGDefinition = {
      id: 't',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
        { id: 'c', type: 'task' },
      ],
      edges: [
        { source: 'a', target: 'b' },
        { source: 'a', target: 'c' },
      ],
    }
    const layers = topologicalSort(dag)
    expect(layers[0]).toEqual(['a'])
    expect(layers[1].sort()).toEqual(['b', 'c'])
  })

  test('fan-in: a,b in parallel then c', () => {
    const dag: DAGDefinition = {
      id: 't',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
        { id: 'c', type: 'task' },
      ],
      edges: [
        { source: 'a', target: 'c' },
        { source: 'b', target: 'c' },
      ],
    }
    const layers = topologicalSort(dag)
    expect(layers[0].sort()).toEqual(['a', 'b'])
    expect(layers[1]).toEqual(['c'])
  })

  test('diamond DAG', () => {
    const dag: DAGDefinition = {
      id: 'diamond',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
        { id: 'c', type: 'task' },
        { id: 'd', type: 'task' },
      ],
      edges: [
        { source: 'a', target: 'b' },
        { source: 'a', target: 'c' },
        { source: 'b', target: 'd' },
        { source: 'c', target: 'd' },
      ],
    }
    const layers = topologicalSort(dag)
    expect(layers[0]).toEqual(['a'])
    expect(layers[1].sort()).toEqual(['b', 'c'])
    expect(layers[2]).toEqual(['d'])
  })
})

// ─── Task 2: DAG Execution Engine ───────────────────────────────

describe('executeDag', () => {
  test('executes single node DAG', async () => {
    const dag: DAGDefinition = {
      id: 'single',
      nodes: [{ id: 'a', type: 'task' }],
      edges: [],
    }
    const tasks = new Map([['a', makeTask('hello')]])
    const result = await executeDag(dag, tasks)
    expect(result.status).toBe('completed')
    expect(result.nodeStates['a'].result).toBe('hello')
  })

  test('executes linear DAG in order', async () => {
    const order: string[] = []
    const dag: DAGDefinition = {
      id: 'linear',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
        { id: 'c', type: 'task' },
      ],
      edges: [
        { source: 'a', target: 'b' },
        { source: 'b', target: 'c' },
      ],
    }
    const tasks = new Map<string, DAGTask>([
      [
        'a',
        async () => {
          order.push('a')
          return 'a'
        },
      ],
      [
        'b',
        async () => {
          order.push('b')
          return 'b'
        },
      ],
      [
        'c',
        async () => {
          order.push('c')
          return 'c'
        },
      ],
    ])
    const result = await executeDag(dag, tasks)
    expect(result.status).toBe('completed')
    expect(order).toEqual(['a', 'b', 'c'])
  })

  test('executes fan-out nodes in parallel', async () => {
    const dag: DAGDefinition = {
      id: 'fanout',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
        { id: 'c', type: 'task' },
      ],
      edges: [
        { source: 'a', target: 'b' },
        { source: 'a', target: 'c' },
      ],
    }
    const tasks = new Map([
      ['a', makeTask('a done')],
      ['b', makeTask('b done', 50)],
      ['c', makeTask('c done', 50)],
    ])
    const result = await executeDag(dag, tasks)
    expect(result.status).toBe('completed')
    expect(result.nodeStates['a'].result).toBe('a done')
    expect(result.nodeStates['b'].result).toBe('b done')
    expect(result.nodeStates['c'].result).toBe('c done')
  })

  test('passes context between layers', async () => {
    const dag: DAGDefinition = {
      id: 'ctx',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
      ],
      edges: [{ source: 'a', target: 'b' }],
    }
    const tasks = new Map([
      ['a', makeTask('from-a')],
      [
        'b',
        async (_input, ctx) => {
          return `got: ${ctx['a_output']}`
        },
      ],
    ])
    const result = await executeDag(dag, tasks)
    expect(result.status).toBe('completed')
    expect(result.context['a_output']).toBe('from-a')
    expect(result.nodeStates['b'].result).toBe('got: from-a')
  })

  test('fails when a node fails with onFailure=fail', async () => {
    const dag: DAGDefinition = {
      id: 'fail-test',
      nodes: [
        { id: 'a', type: 'task', onFailure: 'fail' },
        { id: 'b', type: 'task' },
      ],
      edges: [{ source: 'a', target: 'b' }],
    }
    const tasks = new Map([
      ['a', makeFailingTask('boom')],
      ['b', makeTask('never')],
    ])
    const result = await executeDag(dag, tasks)
    expect(result.status).toBe('failed')
    expect(result.nodeStates['a'].status).toBe('failed')
    expect(result.nodeStates['a'].error).toContain('boom')
  })

  test('skips failed node when onFailure=skip', async () => {
    const dag: DAGDefinition = {
      id: 'skip-test',
      nodes: [
        { id: 'a', type: 'task', onFailure: 'skip' },
        { id: 'b', type: 'task' },
      ],
      edges: [{ source: 'a', target: 'b' }],
    }
    const tasks = new Map([
      ['a', makeFailingTask('boom')],
      ['b', makeTask('b done')],
    ])
    const result = await executeDag(dag, tasks)
    expect(result.status).toBe('completed')
    expect(result.nodeStates['a'].status).toBe('failed')
    expect(result.nodeStates['b'].status).toBe('completed')
  })

  test('retries on failure and succeeds', async () => {
    let attempts = 0
    const dag: DAGDefinition = {
      id: 'retry-ok',
      nodes: [
        {
          id: 'a',
          type: 'task',
          retry: { maxAttempts: 3, backoff: 'fixed', delay: 10 },
        },
      ],
      edges: [],
    }
    const tasks = new Map([
      [
        'a',
        async () => {
          attempts++
          if (attempts < 3) throw new Error(`try ${attempts}`)
          return 'ok'
        },
      ],
    ])
    const result = await executeDag(dag, tasks)
    expect(result.status).toBe('completed')
    expect(result.nodeStates['a'].result).toBe('ok')
    expect(result.nodeStates['a'].attempts).toBe(3)
  })

  test('retries exhaust and fails', async () => {
    const dag: DAGDefinition = {
      id: 'retry-fail',
      nodes: [
        {
          id: 'a',
          type: 'task',
          retry: { maxAttempts: 2, backoff: 'fixed', delay: 10 },
          onFailure: 'fail',
        },
      ],
      edges: [],
    }
    const tasks = new Map([['a', makeFailingTask('always fail')]])
    const result = await executeDag(dag, tasks)
    expect(result.status).toBe('failed')
    expect(result.nodeStates['a'].attempts).toBe(2)
    expect(result.nodeStates['a'].error).toContain('always fail')
  })

  test('cancels execution via AbortSignal', async () => {
    const dag: DAGDefinition = {
      id: 'cancel',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
      ],
      edges: [{ source: 'a', target: 'b' }],
    }
    const ac = new AbortController()
    const tasks = new Map<string, DAGTask>([
      [
        'a',
        async () => {
          ac.abort()
          return 'a done'
        },
      ],
      ['b', makeSlowTask(1000)],
    ])
    const result = await executeDag(dag, tasks, {}, ac.signal)
    expect(result.status).toBe('cancelled')
  })

  test('workflow timeout fails DAG', async () => {
    const dag: DAGDefinition = {
      id: 'timeout',
      nodes: [
        { id: 'a', type: 'task', timeout: 20 },
        { id: 'b', type: 'task' },
      ],
      edges: [{ source: 'a', target: 'b' }],
      timeout: 1000,
    }
    const tasks = new Map([['a', makeSlowTask(5000)]])
    const result = await executeDag(dag, tasks)
    expect(result.status).toBe('failed')
  })

  test('respects maxConcurrency', async () => {
    let maxConcurrent = 0
    let current = 0
    const dag: DAGDefinition = {
      id: 'concurrency',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
        { id: 'c', type: 'task' },
        { id: 'd', type: 'task' },
      ],
      edges: [],
      maxConcurrency: 2,
    }
    const tasks = new Map([
      [
        'a',
        async () => {
          current++
          maxConcurrent = Math.max(maxConcurrent, current)
          await new Promise((r) => setTimeout(r, 50))
          current--
          return 'a'
        },
      ],
      [
        'b',
        async () => {
          current++
          maxConcurrent = Math.max(maxConcurrent, current)
          await new Promise((r) => setTimeout(r, 50))
          current--
          return 'b'
        },
      ],
      [
        'c',
        async () => {
          current++
          maxConcurrent = Math.max(maxConcurrent, current)
          await new Promise((r) => setTimeout(r, 50))
          current--
          return 'c'
        },
      ],
      [
        'd',
        async () => {
          current++
          maxConcurrent = Math.max(maxConcurrent, current)
          await new Promise((r) => setTimeout(r, 50))
          current--
          return 'd'
        },
      ],
    ])
    const result = await executeDag(dag, tasks)
    expect(result.status).toBe('completed')
    expect(maxConcurrent).toBe(2)
  })
})

// ─── Task 3: Task Adapters ──────────────────────────────────────

describe('createTaskAdapter', () => {
  test('wraps a function and executes it', async () => {
    const adapter = createTaskAdapter(async (input) => {
      return `got ${input}`
    })
    const result = await adapter.execute('hello', {})
    expect(result).toBe('got hello')
  })

  test('passes context to wrapped function', async () => {
    const adapter = createTaskAdapter(async (_input, ctx) => {
      return ctx['value']
    })
    const result = await adapter.execute(null, { value: 42 })
    expect(result).toBe(42)
  })

  test('propagates errors from wrapped function', async () => {
    const adapter = createTaskAdapter(async () => {
      throw new Error('adapter error')
    })
    expect(adapter.execute(null, {})).rejects.toThrow(
      'adapter error',
    )
  })
})

// ─── Task 4: Backfill ───────────────────────────────────────────

describe('backfillDag', () => {
  test('reruns only failed nodes', async () => {
    const dag: DAGDefinition = {
      id: 'backfill',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
        { id: 'c', type: 'task' },
      ],
      edges: [
        { source: 'a', target: 'b' },
        { source: 'a', target: 'c' },
      ],
    }
    const previousRun: DAGExecution = {
      workflowId: 'backfill',
      runId: 'run_1',
      status: 'failed',
      nodeStates: {
        a: {
          nodeId: 'a',
          status: 'completed',
          attempts: 1,
          result: 'a done',
          startedAt: 100,
          completedAt: 200,
        },
        b: {
          nodeId: 'b',
          status: 'completed',
          attempts: 1,
          result: 'b done',
          startedAt: 200,
          completedAt: 300,
        },
        c: {
          nodeId: 'c',
          status: 'failed',
          attempts: 2,
          error: 'c failed',
          startedAt: 200,
          completedAt: 300,
        },
      },
      context: {},
    }

    const tasks = new Map([
      ['a', makeTask('a done')],
      ['b', makeTask('b done')],
      ['c', makeTask('c rerun')],
    ])
    const result = await backfillDag(dag, previousRun, tasks)
    expect(result.status).toBe('completed')
    expect(result.nodeStates['a'].result).toBe('a done')
    expect(result.nodeStates['b'].result).toBe('b done')
    expect(result.nodeStates['c'].result).toBe('c rerun')
    expect(result.backfilledFrom).toBe('run_1')
  })

  test('reruns all nodes when rerunAll=true', async () => {
    const dag: DAGDefinition = {
      id: 'rerun-all',
      nodes: [
        { id: 'a', type: 'task' },
        { id: 'b', type: 'task' },
      ],
      edges: [{ source: 'a', target: 'b' }],
    }
    const previousRun: DAGExecution = {
      workflowId: 'rerun-all',
      runId: 'run_1',
      status: 'completed',
      nodeStates: {
        a: {
          nodeId: 'a',
          status: 'completed',
          attempts: 1,
          result: 'old a',
          startedAt: 100,
          completedAt: 200,
        },
        b: {
          nodeId: 'b',
          status: 'completed',
          attempts: 1,
          result: 'old b',
          startedAt: 200,
          completedAt: 300,
        },
      },
      context: {},
    }
    const tasks = new Map([
      ['a', makeTask('new a')],
      ['b', makeTask('new b')],
    ])
    const result = await backfillDag(dag, previousRun, tasks, {}, true)
    expect(result.status).toBe('completed')
    expect(result.nodeStates['a'].result).toBe('new a')
    expect(result.nodeStates['b'].result).toBe('new b')
  })
})

// ─── Task 5: Event Triggers ─────────────────────────────────────

describe('TriggerRegistry', () => {
  test('register and list triggers', () => {
    const registry = new TriggerRegistry()
    registry.register({
      triggerId: 't1',
      workflowId: 'wf1',
      eventPattern: 'order.created',
    })
    registry.register({
      triggerId: 't2',
      workflowId: 'wf2',
      eventPattern: 'payment.received',
    })
    expect(registry.list().length).toBe(2)
  })

  test('rejects duplicate trigger id', () => {
    const registry = new TriggerRegistry()
    registry.register({
      triggerId: 't1',
      workflowId: 'wf1',
      eventPattern: 'order.created',
    })
    expect(() =>
      registry.register({
        triggerId: 't1',
        workflowId: 'wf2',
        eventPattern: 'other',
      }),
    ).toThrow(DAGError)
  })

  test('unregister returns true for existing trigger', () => {
    const registry = new TriggerRegistry()
    registry.register({
      triggerId: 't1',
      workflowId: 'wf1',
      eventPattern: 'test',
    })
    expect(registry.unregister('t1')).toBe(true)
    expect(registry.list().length).toBe(0)
  })

  test('unregister returns false for non-existent trigger', () => {
    const registry = new TriggerRegistry()
    expect(registry.unregister('nonexistent')).toBe(false)
  })

  test('match finds triggers by event pattern', () => {
    const registry = new TriggerRegistry()
    registry.register({
      triggerId: 't1',
      workflowId: 'wf1',
      eventPattern: 'order.created',
    })
    registry.register({
      triggerId: 't2',
      workflowId: 'wf2',
      eventPattern: 'payment',
    })
    const matches = registry.match({ type: 'payment.received', amount: 100 })
    expect(matches.length).toBe(1)
    expect(matches[0].triggerId).toBe('t2')
  })

  test('filter excludes non-matching events', () => {
    const registry = new TriggerRegistry()
    registry.register({
      triggerId: 't1',
      workflowId: 'wf1',
      eventPattern: 'order',
      filter: (event) => Number(event['amount']) > 50,
    })
    const small = registry.match({ type: 'order.created', amount: 10 })
    expect(small.length).toBe(0)
    const large = registry.match({ type: 'order.created', amount: 100 })
    expect(large.length).toBe(1)
  })

  test('get returns trigger by id', () => {
    const registry = new TriggerRegistry()
    registry.register({
      triggerId: 't1',
      workflowId: 'wf1',
      eventPattern: 'test',
    })
    const t = registry.get('t1')
    expect(t?.workflowId).toBe('wf1')
    expect(registry.get('nope')).toBeUndefined()
  })

  test('clear removes all triggers', () => {
    const registry = new TriggerRegistry()
    registry.register({
      triggerId: 't1',
      workflowId: 'wf1',
      eventPattern: 'x',
    })
    registry.register({
      triggerId: 't2',
      workflowId: 'wf2',
      eventPattern: 'y',
    })
    registry.clear()
    expect(registry.list().length).toBe(0)
  })
})
