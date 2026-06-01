import { Hono } from 'hono';
import { getApprovals, getApproval, removeApproval, addLog, getAgents, updateAgent } from '../store';

const app = new Hono();

app.get('/', (c) => {
  const all = getApprovals();
  const risk = c.req.query('risk');
  if (risk && ['LOW', 'MEDIUM', 'HIGH'].includes(risk)) {
    return c.json(all.filter(a => a.risk === risk));
  }
  return c.json(all);
});

app.post('/:id/approve', (c) => {
  const approval = getApproval(c.req.param('id'));
  if (!approval) return c.json({ error: 'Approval not found' }, 404);

  const timeNow = new Date().toTimeString().slice(0, 8);
  addLog({
    timestamp: timeNow,
    department: approval.department,
    message: `✓ Approved: ${approval.action}`,
    type: 'approval',
    color: 'teal',
  });

  const match = getAgents().find(a =>
    a.name.toUpperCase().includes(approval.department.toUpperCase()) ||
    approval.department.toUpperCase().includes(a.name.toUpperCase())
  );

  if (match) {
    updateAgent(match.id, {
      currentTask: approval.action,
      progress: 0,
      lastAction: `Executed: ${approval.action}`,
      lastActionTime: '1s ago',
      logs: [
        { timestamp: timeNow, message: `Approved: ${approval.action}`, type: 'info' },
        ...match.logs,
      ],
    });
  }

  removeApproval(approval.id);
  return c.json({ success: true });
});

app.post('/:id/reject', (c) => {
  const approval = getApproval(c.req.param('id'));
  if (!approval) return c.json({ error: 'Approval not found' }, 404);

  const timeNow = new Date().toTimeString().slice(0, 8);
  addLog({
    timestamp: timeNow,
    department: approval.department,
    message: `✗ Rejected: ${approval.action} — overridden`,
    type: 'warning',
    color: 'rose',
  });

  removeApproval(approval.id);
  return c.json({ success: true });
});

export default app;
