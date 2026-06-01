import 'dotenv/config';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { tenantContext } from './middleware/tenant';
import agents from './routes/agents';
import approvals from './routes/approvals';
import logs from './routes/logs';
import analytics from './routes/analytics';
import organizations from './routes/organizations';
import { env } from './env';
import { serve } from '@hono/node-server';

const app = new Hono();

app.use('/*', cors());
app.use('/api/*', tenantContext);

app.get('/', (c) => c.json({ status: 'ok', service: 'support-analytics-api', storage: env.SUPABASE_URL ? 'supabase' : 'memory' }));

app.route('/api/agents', agents);
app.route('/api/approvals', approvals);
app.route('/api/logs', logs);
app.route('/api/analytics', analytics);
app.route('/api/organizations', organizations);

const port = env.PORT;

console.log(`Server running on http://localhost:${port}`);
console.log(`Storage: ${env.SUPABASE_URL ? 'Supabase' : 'In-Memory (fallback)'}`);

const globalBun = (globalThis as any).Bun;
if (typeof globalBun !== 'undefined') {
  globalBun.serve({ fetch: app.fetch, port });
} else {
  serve({ fetch: app.fetch, port });
}

export default app;