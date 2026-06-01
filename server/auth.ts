import type { Context, Next } from 'hono';
import { createClient } from '@supabase/supabase-js';
import { env } from './env';

const supabaseUrl = env.SUPABASE_URL;
const supabaseAnonKey = env.SUPABASE_ANON_KEY;

export async function requireAuth(c: Context, next: Next) {
  if (!supabaseUrl || !supabaseAnonKey) {
    c.set('user', null);
    c.set('userId', null);
    await next();
    return;
  }

  const authHeader = c.req.header('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    c.status(401);
    return c.json({ error: 'Missing or invalid Authorization header' });
  }

  const token = authHeader.slice(7);
  const supabase = createClient(supabaseUrl, supabaseAnonKey);
  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    c.status(401);
    return c.json({ error: 'Invalid or expired token' });
  }

  c.set('user', data.user);
  c.set('userId', data.user.id);
  await next();
}

export async function optionalAuth(c: Context, next: Next) {
  if (!supabaseUrl || !supabaseAnonKey) {
    c.set('user', null);
    c.set('userId', null);
    await next();
    return;
  }

  const authHeader = c.req.header('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    c.set('user', null);
    c.set('userId', null);
    await next();
    return;
  }

  const token = authHeader.slice(7);
  const supabase = createClient(supabaseUrl, supabaseAnonKey);
  const { data } = await supabase.auth.getUser(token);

  c.set('user', data?.user || null);
  c.set('userId', data?.user?.id || null);
  await next();
}
