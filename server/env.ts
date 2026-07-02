import { z } from 'zod';

function emptyToUndefined(val: unknown): unknown {
  if (typeof val === 'string' && val.trim() === '') return undefined;
  return val;
}

const envSchema = z.object({
  PORT: z.preprocess(emptyToUndefined, z.coerce.number().default(3001)),
  SUPABASE_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  SUPABASE_ANON_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  SUPABASE_SERVICE_ROLE_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  DATABASE_URL: z.preprocess(emptyToUndefined, z.string().optional()),
  NODE_ENV: z.preprocess(
    emptyToUndefined,
    z.enum(['development', 'production', 'test']).default('development'),
  ),
  ANTHROPIC_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  OPENAI_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  GEMINI_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),

  FOUNDER_MASTER_KEY: z.preprocess(emptyToUndefined, z.string().min(32).optional()),
  REQUIRE_REQUEST_SIGNING: z.preprocess(emptyToUndefined, z.enum(['true', 'false']).default('false')),
  ALLOWED_IPS: z.preprocess(emptyToUndefined, z.string().optional()),
});

const FALLBACK_ENV: z.infer<typeof envSchema> = {
  PORT: 3001,
  NODE_ENV: 'development',
};

function parseEnv(): z.infer<typeof envSchema> {
  const result = envSchema.safeParse(process.env);
  if (result.success) return result.data;

  console.warn('⚠️ Environment validation issues:');
  for (const issue of result.error.issues) {
    console.warn(`  - ${issue.path.join('.')}: ${issue.message}`);
  }

  const fallback = envSchema.safeParse(FALLBACK_ENV);
  if (fallback.success) {
    console.warn('⚠️ Using safe defaults (PORT=3001, in-memory storage)');
    return fallback.data;
  }

  return FALLBACK_ENV;
}

export const env = parseEnv();

export const hasApiKeys = !!(env.ANTHROPIC_API_KEY || env.OPENAI_API_KEY || env.GEMINI_API_KEY);

export type Env = z.infer<typeof envSchema>;
