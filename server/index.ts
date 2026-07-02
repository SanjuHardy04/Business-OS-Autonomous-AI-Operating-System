import 'dotenv/config';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { founderOnly } from './middleware/fortress';
import agents from './routes/agents';
import approvals from './routes/approvals';
import logs from './routes/logs';
import analytics from './routes/analytics';
import organizations from './routes/organizations';
import configRoutes from './routes/config';
import { env } from './env';
import { initDataDir } from './config';
import { initKeystore } from './keystore';
import { bootstrapFromDisk } from './bootstrap';
import { serve } from '@hono/node-server';

initDataDir();
initKeystore();
bootstrapFromDisk();

const app = new Hono();

app.use('/*', cors());
app.use('/api/*', founderOnly);

app.get('/', (c) => c.json({ status: 'ok', service: 'business-os-api', storage: env.SUPABASE_URL ? 'supabase' : 'memory' }));

app.route('/api/agents', agents);
app.route('/api/approvals', approvals);
app.route('/api/logs', logs);
app.route('/api/analytics', analytics);
app.route('/api/organizations', organizations);
app.route('/api/config', configRoutes);

const port = env.PORT;

console.log(`Server running on http://localhost:${port}`);
console.log(`Storage: ${env.SUPABASE_URL ? 'Supabase' : 'In-Memory (fallback)'}`);
console.log(`Fortress mode: ${env.FOUNDER_MASTER_KEY ? 'ENABLED' : 'DISABLED (set FOUNDER_MASTER_KEY)'}`);

serve({ fetch: app.fetch, port });

export default app;
