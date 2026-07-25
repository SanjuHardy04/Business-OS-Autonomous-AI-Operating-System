import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import { existsSync } from 'node:fs';
import { rm, mkdir } from 'node:fs/promises';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { TaskEngine } from '../engine';
import type { Task } from '../types';

let testDir: string;

describe('TaskEngine', () => {
  let engine: TaskEngine;

  beforeEach(async () => {
    testDir = mkdtempSync(join(tmpdir(), 'tasks-test-'));
    engine = new TaskEngine({ maxTasks: 1000, autoArchiveDays: 30, dataDir: testDir });
    await engine.init();
  });

  afterEach(async () => {
    await engine.shutdown();
    if (existsSync(testDir)) await rm(testDir, { recursive: true, force: true });
  });

  // ── CRUD ─────────────────────────────────────────────────────

  it('should create a task with pending_approval status', async () => {
    const task = await engine.createTask({ title: 'Test task' });
    expect(task.id).toBeString();
    expect(task.title).toBe('Test task');
    expect(task.status).toBe('pending_approval');
    expect(task.source).toBe('manual');
    expect(task.createdAt).toBeString();
    expect(task.updatedAt).toBeString();
    expect(task.priorityScore).toBe(50);
  });

  it('should get a task by id', async () => {
    const created = await engine.createTask({ title: 'Find me' });
    const found = await engine.getTask(created.id);
    expect(found).not.toBeNull();
    expect(found!.title).toBe('Find me');
  });

  it('should return null for non-existent task', async () => {
    const found = await engine.getTask('nonexistent-id');
    expect(found).toBeNull();
  });

  it('should update a task', async () => {
    const created = await engine.createTask({ title: 'Original' });
    await new Promise(r => setTimeout(r, 10));
    const updated = await engine.updateTask(created.id, { title: 'Updated' });
    expect(updated).not.toBeNull();
    expect(updated!.title).toBe('Updated');
    expect(new Date(updated!.updatedAt).getTime()).toBeGreaterThan(new Date(created.updatedAt).getTime());
  });

  it('should return null when updating non-existent task', async () => {
    const result = await engine.updateTask('nonexistent', { title: 'Nope' });
    expect(result).toBeNull();
  });

  it('should soft-delete a task', async () => {
    const created = await engine.createTask({ title: 'To delete' });
    const deleted = await engine.deleteTask(created.id);
    expect(deleted).toBeTrue();
    const found = await engine.getTask(created.id);
    expect(found).toBeNull();
  });

  it('should permanently delete a task', async () => {
    const created = await engine.createTask({ title: 'Permanent' });
    await engine.deleteTask(created.id, true);
    const found = await engine.getTask(created.id);
    expect(found).toBeNull();
  });

  it('should return false when deleting non-existent task', async () => {
    const result = await engine.deleteTask('nonexistent');
    expect(result).toBeFalse();
  });

  // ── TRANSITIONS ──────────────────────────────────────────────

  it('should approve a task and set status to next_up', async () => {
    const created = await engine.createTask({ title: 'Approve me' });
    expect(created.status).toBe('pending_approval');
    const approved = await engine.approveTasks([created.id]);
    expect(approved).toHaveLength(1);
    expect(approved[0].status).toBe('next_up');
    expect(approved[0].approvedAt).toBeString();
  });

  it('should enforce valid transitions', async () => {
    const created = await engine.createTask({ title: 'Transition test' });
    await expect(engine.updateTask(created.id, { status: 'done' })).rejects.toThrow('Invalid transition');
  });

  it('should allow pending_approval -> next_up transition', async () => {
    const created = await engine.createTask({ title: 'Flow' });
    const updated = await engine.updateTask(created.id, { status: 'next_up' });
    expect(updated!.status).toBe('next_up');
  });

  it('should set completedAt when transitioning to done', async () => {
    const created = await engine.createTask({ title: 'Complete me' });
    await engine.updateTask(created.id, { status: 'next_up' });
    await engine.updateTask(created.id, { status: 'in_progress' });
    const done = await engine.updateTask(created.id, { status: 'done' });
    expect(done!.status).toBe('done');
    expect(done!.completedAt).toBeString();
  });

  it('should allow blocked -> in_progress', async () => {
    const created = await engine.createTask({ title: 'Unblock' });
    await engine.updateTask(created.id, { status: 'next_up' });
    await engine.updateTask(created.id, { status: 'in_progress' });
    await engine.updateTask(created.id, { status: 'blocked' });
    const unblocked = await engine.updateTask(created.id, { status: 'in_progress' });
    expect(unblocked!.status).toBe('in_progress');
  });

  // ── PRIORITY ─────────────────────────────────────────────────

  it('should compute priority score on create', async () => {
    const low = await engine.createTask({ title: 'Low', priority: 'low' });
    expect(low.priorityScore).toBe(30);
    const critical = await engine.createTask({ title: 'Critical', priority: 'critical' });
    expect(critical.priorityScore).toBe(85);
  });

  it('should recompute priority score on priority update', async () => {
    const created = await engine.createTask({ title: 'Recalc', priority: 'low' });
    expect(created.priorityScore).toBe(30);
    const updated = await engine.updateTask(created.id, { priority: 'high' });
    expect(updated!.priorityScore).toBe(70);
  });

  it('should reorder a task (change priority)', async () => {
    const created = await engine.createTask({ title: 'Reorder' });
    const reordered = await engine.reorderTask(created.id, 'high');
    expect(reordered!.priority).toBe('high');
  });

  // ── ASSIGN ───────────────────────────────────────────────────

  it('should assign a task to a user', async () => {
    const created = await engine.createTask({ title: 'Assign me' });
    const assigned = await engine.assignTask(created.id, 'boss');
    expect(assigned!.assignedTo).toBe('boss');
  });

  // ── LIST / FILTER ────────────────────────────────────────────

  it('should list tasks with filters', async () => {
    await engine.createTask({ title: 'Task A', priority: 'high' });
    await engine.createTask({ title: 'Task B', priority: 'low' });
    const result = await engine.listTasks({ priority: 'high' });
    expect(result.tasks).toHaveLength(1);
    expect(result.tasks[0].title).toBe('Task A');
  });

  it('should filter by status', async () => {
    const t1 = await engine.createTask({ title: 'Pending' });
    await engine.approveTasks([t1.id]);
    const result = await engine.listTasks({ status: 'next_up' });
    expect(result.tasks).toHaveLength(1);
  });

  it('should filter by search', async () => {
    await engine.createTask({ title: 'Alpha release' });
    await engine.createTask({ title: 'Beta testing' });
    const result = await engine.listTasks({ search: 'alpha' });
    expect(result.tasks).toHaveLength(1);
    expect(result.tasks[0].title).toContain('Alpha');
  });

  it('should filter by tag', async () => {
    await engine.createTask({ title: 'Tagged', tags: ['urgent'] });
    await engine.createTask({ title: 'Plain' });
    const result = await engine.listTasks({ tag: 'urgent' });
    expect(result.tasks).toHaveLength(1);
  });

  it('should paginate results', async () => {
    for (let i = 0; i < 10; i++) await engine.createTask({ title: `Task ${i}` });
    const page1 = await engine.listTasks({ limit: 3, offset: 0 });
    expect(page1.tasks).toHaveLength(3);
    expect(page1.total).toBe(10);
    const page2 = await engine.listTasks({ limit: 3, offset: 3 });
    expect(page2.tasks).toHaveLength(3);
  });

  it('should sort by title ascending', async () => {
    await engine.createTask({ title: 'Zebra' });
    await engine.createTask({ title: 'Apple' });
    const result = await engine.listTasks({ sortBy: 'title', sortOrder: 'asc' });
    expect(result.tasks[0].title).toBe('Apple');
    expect(result.tasks[result.tasks.length - 1].title).toBe('Zebra');
  });

  it('should filter overdue tasks', async () => {
    const past = new Date();
    past.setDate(past.getDate() - 5);
    const future = new Date();
    future.setDate(future.getDate() + 5);
    const overdueTask = await engine.createTask({
      title: 'Overdue',
      dueDate: past.toISOString(),
    });
    await engine.updateTask(overdueTask.id, { dueDate: past.toISOString() });
    await engine.createTask({
      title: 'Future',
      dueDate: future.toISOString(),
    });
    const result = await engine.listTasks({ overdue: true });
    expect(result.tasks.length).toBeGreaterThanOrEqual(1);
    expect(result.tasks[0].title).toBe('Overdue');
  });

  it('should filter needsApproval tasks', async () => {
    await engine.createTask({ title: 'Needs approval' });
    const result = await engine.listTasks({ needsApproval: true });
    expect(result.tasks.length).toBeGreaterThanOrEqual(1);
    expect(result.tasks[0].status).toBe('pending_approval');
  });

  // ── STATS ────────────────────────────────────────────────────

  it('should return stats', async () => {
    const t1 = await engine.createTask({ title: 'Stats A', priority: 'high', source: 'manual' });
    await engine.createTask({ title: 'Stats B', priority: 'low', source: 'manual' });
    await engine.approveTasks([t1.id]);
    const stats = await engine.getStats();
    expect(stats.total).toBe(2);
    expect(stats.byStatus.next_up).toBeGreaterThanOrEqual(1);
    expect(stats.byStatus.pending_approval).toBeGreaterThanOrEqual(1);
    expect(stats.byPriority.high).toBe(1);
    expect(stats.byPriority.low).toBe(1);
  });

  // ── GENERATE ─────────────────────────────────────────────────

  it('should generate tasks from context lines', async () => {
    const context = 'Fix login bug\nUpdate dashboard\nWrite tests';
    const tasks = await engine.generateTasks('incident', context, 'Urgent fixes');
    expect(tasks.length).toBeGreaterThanOrEqual(1);
    expect(tasks[0].source).toBe('ai_incident');
    expect(tasks[0].status).toBe('pending_approval');
  });

  it('should respect max tasks cap during generation', async () => {
    engine = new TaskEngine({ maxTasks: 2, autoArchiveDays: 30 });
    await engine.init();
    const context = 'A\nB\nC\nD';
    const tasks = await engine.generateTasks('general', context);
    expect(tasks.length).toBeLessThanOrEqual(2);
  });

  // ── ARCHIVE / PRUNE ──────────────────────────────────────────

  it('should auto-archive old done tasks', async () => {
    const task = await engine.createTask({ title: 'Old done task' });
    await engine.updateTask(task.id, { status: 'next_up' });
    await engine.updateTask(task.id, { status: 'in_progress' });
    await engine.updateTask(task.id, { status: 'done' });
    const archived = await engine.autoArchive();
    expect(archived).toBe(0);
  });

  it('should prune excess tasks', async () => {
    for (let i = 0; i < 5; i++) await engine.createTask({ title: `Task ${i}` });
    const pruned = await engine.prune(3);
    expect(pruned).toBe(2);
  });

  // ── TIMELINE ─────────────────────────────────────────────────

  it('should get timeline for a task', async () => {
    const task = await engine.createTask({ title: 'Timeline test' });
    const timeline = await engine.getTimeline(task.id);
    expect(timeline).toHaveLength(1);
    expect(timeline[0].id).toBe(task.id);
  });

  it('should return empty timeline for non-existent task', async () => {
    const timeline = await engine.getTimeline('nonexistent');
    expect(timeline).toHaveLength(0);
  });

  // ── PERSISTENCE ──────────────────────────────────────────────

  it('should persist and reload tasks from disk', async () => {
    await engine.createTask({ title: 'Persist me' });
    await engine.shutdown();
    const engine2 = new TaskEngine({ maxTasks: 1000, autoArchiveDays: 30 });
    await engine2.init();
    const result = await engine2.listTasks({});
    expect(result.total).toBeGreaterThanOrEqual(1);
    expect(result.tasks.some((t: Task) => t.title === 'Persist me')).toBeTrue();
    await engine2.shutdown();
  });

  // ── APPROVE SUGGESTED ────────────────────────────────────────

  it('should approve a suggested task', async () => {
    const created = await engine.createTask({ title: 'Suggested' });
    const approved = await engine.approveSuggested(created.id);
    expect(approved!.status).toBe('next_up');
    expect(approved!.approvedAt).toBeString();
  });

  it('should return null when approving non-existent suggested task', async () => {
    const result = await engine.approveSuggested('nonexistent');
    expect(result).toBeNull();
  });
});
