import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as schema from './schema';
import { env } from '../env';

export type Db = ReturnType<typeof drizzle>;

const CONNECT_TIMEOUT_MS = 10_000;

let db: Db | null = null;
let supabase: SupabaseClient | null = null;
let postgresClient: ReturnType<typeof postgres> | null = null;
let initPromise: Promise<void> | null = null;
let initFailed = false;

export function isConfigured(): boolean {
  return !!(env.SUPABASE_URL?.trim() && env.SUPABASE_ANON_KEY?.trim());
}

async function initializeDatabase(): Promise<void> {
  if (!isConfigured()) return;

  try {
    supabase = createClient(env.SUPABASE_URL!, env.SUPABASE_ANON_KEY!);

    const databaseUrl = env.DATABASE_URL?.trim();
    if (!databaseUrl) return;

    postgresClient = postgres(databaseUrl, {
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

    db = drizzle(postgresClient, { schema });
  } catch (err) {
    initFailed = true;
    console.warn('⚠️ Database initialization failed — falling back to in-memory storage');
    console.warn(`  ${err instanceof Error ? err.message : String(err)}`);

    if (postgresClient) {
      await postgresClient.end({ timeout: 1 }).catch(() => {});
      postgresClient = null;
    }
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

export { schema };
