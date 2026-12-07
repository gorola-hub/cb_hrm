import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

export async function setup() {
  const envTestPath = path.resolve(process.cwd(), '.env.test');
  if (fs.existsSync(envTestPath)) {
    dotenv.config({ path: envTestPath, override: true });
  }

  const testDbUrl =
    process.env.DATABASE_URL ||
    'postgresql://cb_user:cb_password@127.0.0.1:5432/cb_hrm_test';

  let dbName = '';
  try {
    dbName = new URL(testDbUrl).pathname.replace(/^\//, '');
  } catch {
    throw new Error(`[Vitest Global Setup] Invalid test DATABASE_URL: ${testDbUrl}`);
  }

  if (!dbName.endsWith('_test')) {
    throw new Error(
      `[Vitest Global Setup] Refusing to run tests against non-test database "${dbName}". Point .env.test DATABASE_URL to cb_hrm_test.`
    );
  }

  const execEnv = { ...process.env, DATABASE_URL: testDbUrl };

  execSync('node scripts/bootstrap-ci-crm-tables.mjs', {
    env: execEnv,
    stdio: 'inherit',
  });
  execSync('npx prisma migrate deploy', {
    env: execEnv,
    stdio: 'inherit',
  });
  execSync('npx tsx prisma/seed.ts', {
    env: execEnv,
    stdio: 'inherit',
  });
}
