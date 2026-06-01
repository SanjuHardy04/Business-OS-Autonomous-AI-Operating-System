import { serve } from 'bun';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import agents from './routes/agents';
import approvals from './routes/approvals';
import logs from './routes/logs';
import analytics from './routes/analytics';

const app = new Hono();

app.use('/*', cors());

app.get('/', (c) => c.json({ status: 'ok', service: 'support-analytics-api' }));

app.route('/api/agents', agents);
app.route('/api/approvals', approvals);
app.route('/api/logs', logs);
app.route('/api/analytics', analytics);

const port = parseInt(process.env.PORT || '3001', 10);

console.log(`Server running on http://localhost:${port}`);

serve({ fetch: app.fetch, port });
