import { env } from '../env';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import type { SupabaseClient } from '@supabase/supabase-js';

export type Db = PostgresJsDatabase<Record<string, unknown>>;

const CONNECT_TIMEOUT_MS = 10_000;

let db: Db | null = null;
let supabase: SupabaseClient | null = null;
let initPromise: Promise<void> | null = null;
let initFailed = false;

export function isConfigured(): boolean {
  return !!(env.SUPABASE_URL?.trim() && env.SUPABASE_ANON_KEY?.trim());
}

async function initializeDatabase(): Promise<void> {
  if (!isConfigured()) return;

  try {
    const { createClient } = await import('@supabase/supabase-js');
    supabase = createClient(env.SUPABASE_URL!, env.SUPABASE_ANON_KEY!);

    const databaseUrl = env.DATABASE_URL?.trim();
    if (!databaseUrl) return;

    const postgres = (await import('postgres')).default;
    const { drizzle } = await import('drizzle-orm/postgres-js');
    const schema = await import('./schema');

    const postgresClient = postgres(databaseUrl, {
      prepare: false,
      connect_timeout: 10,
      idle_timeout: 20,
      max: 1,
    });

    await Promise.race([
      postgresClient`SELECT 1`,
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error(`Database connection timeout (${CONNECT_TIMEOUT_MS / 1000}s)`)), CONNECT_TIMEOUT_MS);
      }),
    ]);

    db = drizzle(postgresClient, { schema }) as unknown as Db;
  } catch (err) {
    initFailed = true;
    console.warn('⚠️ Database initialization failed — falling back to in-memory storage');
    console.warn(`  ${err instanceof Error ? err.message : String(err)}`);

    db = null;
    supabase = null;
  }
}

export async function ensureDatabase(): Promise<void> {
  if (!isConfigured() || db || initFailed) return;
  if (!initPromise) initPromise = initializeDatabase();
  await initPromise;
}

export async function getDb(): Promise<Db | null> {
  await ensureDatabase();
  return db;
}

export async function getSupabase(): Promise<SupabaseClient | null> {
  await ensureDatabase();
  return supabase;
}

export async function isDatabaseReady(): Promise<boolean> {
  await ensureDatabase();
  return db !== null;
}
