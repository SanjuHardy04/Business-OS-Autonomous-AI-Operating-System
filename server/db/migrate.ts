import 'dotenv/config';
import { existsSync } from 'fs';
import { resolve } from 'path';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { migrate } from 'drizzle-orm/postgres-js/migrator';

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.log('No DATABASE_URL set — skipping migration (database is optional).');
    process.exit(0);
  }

  const migrationsDir = resolve('server/db/migrations');
  if (!existsSync(migrationsDir)) {
    console.error(`ERROR: Migrations directory not found at ${migrationsDir}. Cannot run migrations.`);
    process.exit(1);
  }

  const client = postgres(url, { max: 1 });
  const db = drizzle(client);

  console.log('Running migrations...');
  await migrate(db, { migrationsFolder: migrationsDir });
  console.log('Migrations complete.');
  await client.end();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
