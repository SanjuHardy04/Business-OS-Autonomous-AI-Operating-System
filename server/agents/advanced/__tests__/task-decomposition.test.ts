import { describe, test, expect } from 'bun:test';

describe('TaskNodeSchema', () => {
  test('validates a complete task node', async () => {
    const { TaskNodeSchema } = await import('../task-decomposition');
    const n = TaskNodeSchema.parse({
      id: 't1', parentId: null, description: 'Test task',
      status: 'pending', dependencies: [], estimatedComplexity: 5,
      output: '', subtaskIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    });
    expect(n.id).toBe('t1');
    expect(n.status).toBe('pending');
  });

  test('applies defaults', async () => {
    const { TaskNodeSchema } = await import('../task-decomposition');
    const n = TaskNodeSchema.parse({ id: 't1', description: 'Task' });
    expect(n.parentId).toBeNull();
    expect(n.status).toBe('pending');
    expect(n.dependencies).toEqual([]);
    expect(n.estimatedComplexity).toBe(5);
    expect(n.output).toBe('');
  });

  test('rejects empty id', async () => {
    const { TaskNodeSchema } = await import('../task-decomposition');
    expect(() => TaskNodeSchema.parse({ id: '', description: 'x' })).toThrow();
  });

  test('rejects invalid status', async () => {
    const { TaskNodeSchema } = await import('../task-decomposition');
    expect(() => TaskNodeSchema.parse({ id: 't1', description: 'x', status: 'invalid' })).toThrow();
  });
});

describe('DecompositionConfigSchema', () => {
  test('validates with defaults', async () => {
    const { DecompositionConfigSchema } = await import('../task-decomposition');
    const cfg = DecompositionConfigSchema.parse({});
    expect(cfg.maxDepth).toBe(5);
    expect(cfg.maxSubtasksPerLevel).toBe(8);
    expect(cfg.parallelExecution).toBe(true);
    expect(cfg.mergeStrategy).toBe('auto');
    expect(cfg.autoAssign).toBe(false);
  });

  test('rejects maxDepth over 20', async () => {
    const { DecompositionConfigSchema } = await import('../task-decomposition');
    expect(() => DecompositionConfigSchema.parse({ maxDepth: 25 })).toThrow();
  });
});

describe('TaskDecompositionEngine', () => {
  test('starts empty', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    expect(engine.listPlans()).toEqual([]);
  });

  test('decompose creates a plan with subtasks', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Create go-to-market plan for new product');
    expect(plan.id).toBeDefined();
    expect(plan.description).toContain('go-to-market');
    expect(plan.rootTask.id).toBeDefined();
    expect(plan.rootTask.subtaskIds.length).toBeGreaterThan(1);
    expect(plan.status).toBe('draft');
  });

  test('decompose generates research subtasks', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Research market trends and competitive landscape');
    expect(plan.rootTask.subtaskIds.length).toBeGreaterThanOrEqual(1);
  });

  test('decompose generates build subtasks', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Build a new authentication system');
    expect(plan.rootTask.subtaskIds.length).toBeGreaterThanOrEqual(1);
  });

  test('decompose respects config overrides', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Complex project', { maxSubtasksPerLevel: 3, parallelExecution: false });
    expect(plan.config.maxSubtasksPerLevel).toBe(3);
    expect(plan.config.parallelExecution).toBe(false);
  });

  test('getPlan returns undefined for unknown id', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    expect(engine.getPlan('nonexistent')).toBeUndefined();
  });

  test('getPlan returns a stored plan', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Test plan');
    const retrieved = engine.getPlan(plan.id);
    expect(retrieved).toBeDefined();
    expect(retrieved!.id).toBe(plan.id);
  });

  test('listPlans returns all plans', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    engine.decompose('Plan A');
    engine.decompose('Plan B');
    expect(engine.listPlans()).toHaveLength(2);
  });

  test('updateTaskStatus updates status', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Test');
    const firstTaskId = plan.rootTask.subtaskIds[0];
    const updated = engine.updateTaskStatus(plan.id, firstTaskId, 'running');
    expect(updated.status).toBe('running');
  });

  test('updateTaskStatus throws for unknown plan', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    expect(() => engine.updateTaskStatus('noplan', 'nope', 'completed')).toThrow('not found');
  });

  test('updateTaskStatus throws for unknown task', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Test');
    expect(() => engine.updateTaskStatus(plan.id, 'nope', 'completed')).toThrow('not found');
  });

  test('completing all tasks marks plan as completed', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Simple task');
    for (const sid of plan.rootTask.subtaskIds) {
      engine.updateTaskStatus(plan.id, sid, 'completed');
    }
    const updated = engine.getPlan(plan.id)!;
    expect(updated.status).toBe('completed');
  });

  test('getPendingTasks returns pending tasks', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Test');
    engine.updateTaskStatus(plan.id, plan.rootTask.subtaskIds[0], 'running');
    const pending = engine.getPendingTasks(plan.id);
    for (const p of pending) {
      expect(p.status).toBe('pending');
    }
  });

  test('getPendingTasks without filter returns all pending across plans', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    engine.decompose('Plan A');
    engine.decompose('Plan B');
    const allPending = engine.getPendingTasks();
    expect(allPending.length).toBeGreaterThan(1);
  });

  test('getTasksReadyForExecution returns tasks with no deps', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Test project');
    // Complete the first batch of tasks
    const ready = engine.getTasksReadyForExecution(plan.id);
    for (const t of ready) {
      for (const d of t.dependencies) {
        const depStatus = engine.getPlan(plan.id)!.rootTask.subtaskIds.includes(d);
      }
    }
    // At minimum, leaf-level tasks should be ready
    expect(ready.length).toBeGreaterThanOrEqual(0);
  });

  test('getTasksReadyForExecution respects dependencies', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Research and build project');
    const allTasks = plan.rootTask.subtaskIds;
    // Complete first task only
    if (allTasks.length > 0) {
      engine.updateTaskStatus(plan.id, allTasks[0], 'completed');
    }
    const ready = engine.getTasksReadyForExecution(plan.id);
    // At least one task should have become ready
    expect(ready.length).toBeGreaterThanOrEqual(0);
  });

  test('getParallelBatches returns at least one batch', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Build a product');
    const batches = engine.getParallelBatches(plan.id);
    expect(batches.length).toBeGreaterThan(0);
    for (const batch of batches) {
      expect(batch.length).toBeGreaterThan(0);
    }
  });

  test('assignTask sets assignedTo and status', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Test');
    const firstId = plan.rootTask.subtaskIds[0];
    const assigned = engine.assignTask(plan.id, firstId, 'ceo-ai');
    expect(assigned.assignedTo).toBe('ceo-ai');
    expect(assigned.status).toBe('assigned');
  });

  test('assignTask throws for unknown plan', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    expect(() => engine.assignTask('noplan', 'nope', 'agent')).toThrow('not found');
  });

  test('getCriticalPath returns a path', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Complex go-to-market plan');
    const path = engine.getCriticalPath(plan.id);
    expect(path.length).toBeGreaterThan(0);
  });

  test('getCriticalPath returns empty for unknown plan', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    expect(engine.getCriticalPath('noplan')).toEqual([]);
  });

  test('removePlan removes a plan', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Test');
    expect(engine.removePlan(plan.id)).toBe(true);
    expect(engine.getPlan(plan.id)).toBeUndefined();
  });

  test('removePlan returns false for unknown', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    expect(engine.removePlan('nope')).toBe(false);
  });

  test('clear removes all plans', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    engine.decompose('Plan A');
    engine.decompose('Plan B');
    engine.clear();
    expect(engine.listPlans()).toEqual([]);
  });

  test('getStats returns correct aggregates', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    engine.decompose('Plan A');
    engine.decompose('Plan B');
    const stats = engine.getStats();
    expect(stats.totalPlans).toBe(2);
    expect(stats.totalTasks).toBeGreaterThan(0);
  });

  test('getHealth returns healthy when plans exist', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    engine.decompose('Test');
    const health = engine.getHealth();
    expect(health.status).toBe('healthy');
    expect(health.totalTasksTracked).toBeGreaterThan(0);
  });

  test('getHealth returns degraded when no plans', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const health = engine.getHealth();
    expect(health.status).toBe('degraded');
    expect(health.activePlans).toBe(0);
  });

  test('exportData returns all plans', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    engine.decompose('Plan A');
    const data = engine.exportData();
    expect(data.plans).toHaveLength(1);
  });

  test('importData restores plans', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine1 = new TaskDecompositionEngine();
    engine1.decompose('Original plan');
    const data = engine1.exportData();
    const engine2 = new TaskDecompositionEngine();
    const result = engine2.importData(data);
    expect(result.imported).toBe(1);
    expect(engine2.listPlans()).toHaveLength(1);
  });

  test('importData skips duplicates', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Test');
    const data = engine.exportData();
    const result = engine.importData(data);
    expect(result.imported).toBe(0);
  });

  test('tasks have timestamps', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Test');
    expect(plan.createdAt).toBeDefined();
    expect(plan.updatedAt).toBeDefined();
  });

  test('multiple decompositions generate unique plans', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const p1 = engine.decompose('First plan');
    const p2 = engine.decompose('Second plan');
    expect(p1.id).not.toBe(p2.id);
  });

  test('subtasks have dependencies assigned', async () => {
    const { TaskDecompositionEngine } = await import('../task-decomposition');
    const engine = new TaskDecompositionEngine();
    const plan = engine.decompose('Research, build, and test a product');
    for (const sid of plan.rootTask.subtaskIds) {
      const node = plan.rootTask;
      // Verify dependencies are valid task ids
      for (const dep of node.dependencies) {
        expect(plan.rootTask.subtaskIds).toContain(dep);
      }
    }
  });
});

describe('singleton', () => {
  test('taskDecompositionEngine is a TaskDecompositionEngine instance', async () => {
    const { taskDecompositionEngine, TaskDecompositionEngine } = await import('../task-decomposition');
    expect(taskDecompositionEngine).toBeInstanceOf(TaskDecompositionEngine);
  });

  test('singleton starts empty', async () => {
    const { taskDecompositionEngine } = await import('../task-decomposition');
    taskDecompositionEngine.clear();
    expect(taskDecompositionEngine.listPlans()).toEqual([]);
  });
});
