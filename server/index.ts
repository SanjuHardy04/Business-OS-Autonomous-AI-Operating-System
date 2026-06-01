import 'dotenv/config';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import agents from './routes/agents';
import approvals from './routes/approvals';
import logs from './routes/logs';
import analytics from './routes/analytics';
import { env } from './env';

const app = new Hono();

app.use('/*', cors());

app.get('/', (c) => c.json({ status: 'ok', service: 'support-analytics-api', storage: env.SUPABASE_URL ? 'supabase' : 'memory' }));

app.route('/api/agents', agents);
app.route('/api/approvals', approvals);
app.route('/api/logs', logs);
app.route('/api/analytics', analytics);

const port = env.PORT;

console.log(`Server running on http://localhost:${port}`);
console.log(`Storage: ${env.SUPABASE_URL ? 'Supabase' : 'In-Memory (fallback)'}`);

export default app;
