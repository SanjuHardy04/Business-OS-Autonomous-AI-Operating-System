import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { createClient } from '@supabase/supabase-js';
import * as schema from './schema';
import { env } from '../env';

let db: ReturnType<typeof drizzle> | null = null;
let supabase: ReturnType<typeof createClient> | null = null;

const isConfigured = !!(env.SUPABASE_URL && env.SUPABASE_ANON_KEY);

if (isConfigured) {
  supabase = createClient(env.SUPABASE_URL!, env.SUPABASE_ANON_KEY!);

  if (env.DATABASE_URL) {
    const client = postgres(env.DATABASE_URL, { prepare: false });
    db = drizzle(client, { schema });
  }
}

export { db, supabase, isConfigured, schema };
