import { Hono } from 'hono';
import { getApprovals, getApproval, removeApproval, addLog, getAgents, updateAgent } from '../store';

const app = new Hono();

app.get('/', async (c) => {
  const orgId = c.get('orgId') as string | undefined;
  const all = await getApprovals(orgId);
  const risk = c.req.query('risk');
  if (risk && ['LOW', 'MEDIUM', 'HIGH'].includes(risk)) {
    return c.json(all.filter(a => a.risk === risk));
  }
  return c.json(all);
});

app.post('/:id/approve', async (c) => {
  const orgId = c.get('orgId') as string | undefined;
  const approval = await getApproval(c.req.param('id'), orgId);
  if (!approval) return c.json({ error: 'Approval not found' }, 404);

  const timeNow = new Date().toTimeString().slice(0, 8);
  await addLog({
    timestamp: timeNow,
    department: approval.department,
    message: `✓ Approved: ${approval.action}`,
    type: 'approval',
    color: 'teal',
  }, orgId);

  const agents = await getAgents(orgId);
  const match = agents.find(a =>
    a.name.toUpperCase().includes(approval.department.toUpperCase()) ||
    approval.department.toUpperCase().includes(a.name.toUpperCase())
  );

  if (match) {
    await updateAgent(match.id, {
      currentTask: approval.action,
      progress: 0,
      lastAction: `Executed: ${approval.action}`,
      lastActionTime: '1s ago',
      logs: [{ timestamp: timeNow, message: `Approved: ${approval.action}`, type: 'info' }, ...match.logs],
    }, orgId);
  }

  await removeApproval(approval.id, orgId);
  return c.json({ success: true });
});

app.post('/:id/reject', async (c) => {
  const orgId = c.get('orgId') as string | undefined;
  const approval = await getApproval(c.req.param('id'), orgId);
  if (!approval) return c.json({ error: 'Approval not found' }, 404);

  const timeNow = new Date().toTimeString().slice(0, 8);
  await addLog({
    timestamp: timeNow,
    department: approval.department,
    message: `✗ Rejected: ${approval.action} — overridden`,
    type: 'warning',
    color: 'rose',
  }, orgId);

  await removeApproval(approval.id, orgId);
  return c.json({ success: true });
});

export default app;