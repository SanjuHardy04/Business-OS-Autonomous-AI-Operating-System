import { describe, test, expect, beforeEach } from 'bun:test';
import { AgentQueue, agentQueue, type QueueTask, type TaskPriority } from '../queue';

describe('AgentQueue', () => {
  let queue: AgentQueue;

  beforeEach(() => {
    queue = new AgentQueue();
  });

  describe('enqueue and dequeue', () => {
    test('enqueue adds a task to the queue', () => {
      const task = queue.enqueue('agent-a', 'do something');
      expect(task.id).toBeTruthy();
      expect(task.agentId).toBe('agent-a');
      expect(task.task).toBe('do something');
      expect(task.priority).toBe(3);
      expect(task.status).toBe('queued');
      expect(task.enqueuedAt).toBeTruthy();
    });

    test('enqueue accepts custom priority', () => {
      const task = queue.enqueue('agent-a', 'urgent', 1);
      expect(task.priority).toBe(1);
    });

    test('enqueue accepts metadata', () => {
      const task = queue.enqueue('agent-a', 'task', 3, { source: 'web' });
      expect(task.metadata).toEqual({ source: 'web' });
    });

    test('dequeue returns highest priority task', () => {
      queue.enqueue('agent-a', 'low', 5);
      queue.enqueue('agent-a', 'urgent', 1);
      queue.enqueue('agent-a', 'normal', 3);

      const first = queue.dequeue('agent-a')!;
      expect(first.task).toBe('urgent');
      expect(first.priority).toBe(1);
      expect(first.status).toBe('running');
      expect(first.startedAt).toBeTruthy();
    });

    test('dequeue respects FIFO within same priority', () => {
      queue.enqueue('agent-a', 'first', 3);
      queue.enqueue('agent-a', 'second', 3);
      queue.enqueue('agent-a', 'third', 3);

      expect(queue.dequeue('agent-a')!.task).toBe('first');
      expect(queue.dequeue('agent-a')!.task).toBe('second');
      expect(queue.dequeue('agent-a')!.task).toBe('third');
    });

    test('dequeue returns undefined for empty queue', () => {
      expect(queue.dequeue('agent-a')).toBeUndefined();
    });

    test('dequeue returns undefined for unknown agent', () => {
      expect(queue.dequeue('nonexistent')).toBeUndefined();
    });
  });

  describe('peek', () => {
    test('peek returns highest priority task without removing it', () => {
      queue.enqueue('agent-a', 'important', 1);
      queue.enqueue('agent-a', 'normal', 3);

      const peeked = queue.peek('agent-a')!;
      expect(peeked.task).toBe('important');
      expect(peeked.status).toBe('queued');
      expect(queue.size('agent-a')).toBe(2);
    });

    test('peek returns undefined for empty queue', () => {
      expect(queue.peek('agent-a')).toBeUndefined();
    });
  });

  describe('complete and fail', () => {
    test('complete marks task as completed', () => {
      const task = queue.enqueue('agent-a', 'task');
      queue.dequeue('agent-a');
      const result = queue.complete(task.id, 'done!');
      expect(result).toBeDefined();
      expect(result!.status).toBe('completed');
      expect(result!.result).toBe('done!');
      expect(result!.completedAt).toBeTruthy();
    });

    test('complete returns undefined for unknown id', () => {
      expect(queue.complete('nonexistent', 'done')).toBeUndefined();
    });

    test('complete returns undefined for non-running task', () => {
      const task = queue.enqueue('agent-a', 'task');
      expect(queue.complete(task.id, 'done')).toBeUndefined();
    });

    test('fail marks queued task as failed and removes from queue', () => {
      const task = queue.enqueue('agent-a', 'task');
      expect(queue.size('agent-a')).toBe(1);
      const result = queue.fail(task.id, 'something broke');
      expect(result).toBeDefined();
      expect(result!.status).toBe('failed');
      expect(result!.error).toBe('something broke');
      expect(queue.size('agent-a')).toBe(0);
    });

    test('fail marks running task as failed', () => {
      const task = queue.enqueue('agent-a', 'task');
      queue.dequeue('agent-a');
      const result = queue.fail(task.id, 'runtime error');
      expect(result!.status).toBe('failed');
      expect(result!.error).toBe('runtime error');
    });

    test('fail returns undefined for unknown id', () => {
      expect(queue.fail('nonexistent', 'err')).toBeUndefined();
    });
  });

  describe('cancel', () => {
    test('cancel removes queued task', () => {
      const task = queue.enqueue('agent-a', 'task');
      expect(queue.size('agent-a')).toBe(1);
      expect(queue.cancel(task.id)).toBe(true);
      expect(queue.get(task.id)!.status).toBe('cancelled');
      expect(queue.size('agent-a')).toBe(0);
    });

    test('cancel running task marks it cancelled', () => {
      const task = queue.enqueue('agent-a', 'task');
      queue.dequeue('agent-a');
      expect(queue.cancel(task.id)).toBe(true);
      expect(queue.get(task.id)!.status).toBe('cancelled');
    });

    test('cancel returns false for completed task', () => {
      const task = queue.enqueue('agent-a', 'task');
      queue.dequeue('agent-a');
      queue.complete(task.id, 'done');
      expect(queue.cancel(task.id)).toBe(false);
    });

    test('cancel returns false for unknown id', () => {
      expect(queue.cancel('nonexistent')).toBe(false);
    });
  });

  describe('promote', () => {
    test('promote increases priority by one', () => {
      const task = queue.enqueue('agent-a', 'task', 3);
      expect(queue.promote(task.id)).toBe(true);
      expect(queue.get(task.id)!.priority).toBe(2);
    });

    test('promote returns false for priority 1 task', () => {
      const task = queue.enqueue('agent-a', 'task', 1);
      expect(queue.promote(task.id)).toBe(false);
    });

    test('promote returns false for non-queued task', () => {
      const task = queue.enqueue('agent-a', 'task');
      queue.dequeue('agent-a');
      expect(queue.promote(task.id)).toBe(false);
    });

    test('promote returns false for unknown id', () => {
      expect(queue.promote('nonexistent')).toBe(false);
    });
  });

  describe('get and getAll', () => {
    test('get returns task by id', () => {
      const task = queue.enqueue('agent-a', 'task');
      expect(queue.get(task.id)!.id).toBe(task.id);
    });

    test('get returns undefined for unknown id', () => {
      expect(queue.get('nonexistent')).toBeUndefined();
    });

    test('getAll returns all tasks', () => {
      queue.enqueue('agent-a', 'task1');
      queue.enqueue('agent-b', 'task2');
      queue.enqueue('agent-a', 'task3');
      expect(queue.getAll().length).toBe(3);
    });

    test('getAll filters by agentId', () => {
      queue.enqueue('agent-a', 'task1');
      queue.enqueue('agent-b', 'task2');
      const tasks = queue.getAll('agent-a');
      expect(tasks.length).toBe(1);
      expect(tasks[0].agentId).toBe('agent-a');
    });

    test('getQueued returns only queued tasks', () => {
      const t1 = queue.enqueue('agent-a', 'task1');
      queue.enqueue('agent-a', 'task2');
      queue.dequeue('agent-a');
      const queued = queue.getQueued('agent-a');
      expect(queued.length).toBe(1);
      expect(queued[0].id).not.toBe(t1.id);
    });

    test('getRunning returns only running tasks', () => {
      const task = queue.enqueue('agent-a', 'task');
      queue.dequeue('agent-a');
      const running = queue.getRunning('agent-a');
      expect(running.length).toBe(1);
      expect(running[0].id).toBe(task.id);
    });
  });

  describe('size and hasNext', () => {
    test('size returns queued count', () => {
      expect(queue.size('agent-a')).toBe(0);
      queue.enqueue('agent-a', 't1');
      queue.enqueue('agent-a', 't2');
      expect(queue.size('agent-a')).toBe(2);
    });

    test('size returns 0 for unknown agent', () => {
      expect(queue.size('nonexistent')).toBe(0);
    });

    test('totalSize returns sum across all agents', () => {
      queue.enqueue('agent-a', 't1');
      queue.enqueue('agent-b', 't2');
      queue.enqueue('agent-c', 't3');
      expect(queue.totalSize).toBe(3);
    });

    test('hasNext returns true when tasks queued', () => {
      queue.enqueue('agent-a', 't1');
      expect(queue.hasNext('agent-a')).toBe(true);
    });

    test('hasNext returns false when no tasks', () => {
      expect(queue.hasNext('agent-a')).toBe(false);
    });
  });

  describe('stats', () => {
    test('stats returns correct counts', () => {
      const t1 = queue.enqueue('agent-a', 't1');
      queue.enqueue('agent-b', 't2');
      queue.dequeue('agent-a');
      queue.complete(t1.id, 'done');
      queue.enqueue('agent-a', 't3', 5);
      queue.fail('nonexistent-id', 'err');

      const s = queue.stats();
      expect(s.totalTasks).toBe(3);
      expect(s.totalQueued).toBe(2);
      expect(s.totalRunning).toBe(0);
      expect(s.totalCompleted).toBe(1);
      expect(s.agents).toBe(2);
      expect(s.perAgent['agent-a'].queued).toBe(1);
      expect(s.perAgent['agent-b'].queued).toBe(1);
    });

    test('stats on empty queue returns zeros', () => {
      const s = queue.stats();
      expect(s.totalTasks).toBe(0);
      expect(s.totalQueued).toBe(0);
      expect(s.agents).toBe(0);
    });
  });

  describe('clear', () => {
    test('clear removes all tasks', () => {
      queue.enqueue('agent-a', 't1');
      queue.enqueue('agent-b', 't2');
      queue.clear();
      expect(queue.totalSize).toBe(0);
      expect(queue.getAll().length).toBe(0);
    });

    test('clear with agentId removes only that agent', () => {
      queue.enqueue('agent-a', 't1');
      queue.enqueue('agent-b', 't2');
      queue.clear('agent-a');
      expect(queue.size('agent-a')).toBe(0);
      expect(queue.size('agent-b')).toBe(1);
    });
  });

  describe('clearCompleted', () => {
    test('clearCompleted removes completed/failed/cancelled tasks', () => {
      const t1 = queue.enqueue('agent-a', 't1');
      const t2 = queue.enqueue('agent-a', 't2');
      queue.dequeue('agent-a');
      queue.complete(t1.id, 'done');
      queue.cancel(t2.id);
      queue.enqueue('agent-a', 't3');
      queue.clearCompleted();
      expect(queue.getAll().length).toBe(1);
      expect(queue.get(t1.id)).toBeUndefined();
      expect(queue.get(t2.id)).toBeUndefined();
      expect(queue.get(t2.id)).toBeUndefined();
    });
  });

  describe('events', () => {
    test('on enqueued fires when task added', () => {
      let fired = false;
      queue.on('enqueued', () => { fired = true; });
      queue.enqueue('agent-a', 'task');
      expect(fired).toBe(true);
    });

    test('on started fires when task dequeued', () => {
      let fired = false;
      queue.on('started', () => { fired = true; });
      queue.enqueue('agent-a', 'task');
      queue.dequeue('agent-a');
      expect(fired).toBe(true);
    });

    test('on completed fires when task completes', () => {
      let fired: QueueTask | undefined;
      queue.on('completed', (e) => { fired = e.task; });
      const t = queue.enqueue('agent-a', 'task');
      queue.dequeue('agent-a');
      queue.complete(t.id, 'result');
      expect(fired?.id).toBe(t.id);
    });

    test('on failed fires when task fails', () => {
      let fired = false;
      queue.on('failed', () => { fired = true; });
      const t = queue.enqueue('agent-a', 'task');
      queue.fail(t.id, 'err');
      expect(fired).toBe(true);
    });

    test('on cancelled fires when task cancelled', () => {
      let fired = false;
      queue.on('cancelled', () => { fired = true; });
      const t = queue.enqueue('agent-a', 'task');
      queue.cancel(t.id);
      expect(fired).toBe(true);
    });

    test('on promoted fires when task promoted', () => {
      let fired = false;
      queue.on('promoted', () => { fired = true; });
      const t = queue.enqueue('agent-a', 'task', 3);
      queue.promote(t.id);
      expect(fired).toBe(true);
    });

    test('unsubscribe removes listener', () => {
      let count = 0;
      const unsub = queue.on('enqueued', () => { count++; });
      unsub();
      queue.enqueue('agent-a', 'task');
      expect(count).toBe(0);
    });

    test('bad listener does not crash', () => {
      queue.on('enqueued', () => { throw new Error('oops'); });
      expect(() => queue.enqueue('agent-a', 'task')).not.toThrow();
    });
  });

  describe('multi-agent isolation', () => {
    test('queues for different agents are independent', () => {
      queue.enqueue('agent-a', 'task-a1');
      queue.enqueue('agent-a', 'task-a2');
      queue.enqueue('agent-b', 'task-b1');

      expect(queue.size('agent-a')).toBe(2);
      expect(queue.size('agent-b')).toBe(1);
      expect(queue.dequeue('agent-a')!.agentId).toBe('agent-a');
      expect(queue.dequeue('agent-b')!.agentId).toBe('agent-b');
      expect(queue.size('agent-a')).toBe(1);
      expect(queue.size('agent-b')).toBe(0);
    });
  });

  describe('singleton', () => {
    test('agentQueue is defined', () => {
      expect(agentQueue).toBeDefined();
      expect(agentQueue).toBeInstanceOf(AgentQueue);
    });
  });
});
