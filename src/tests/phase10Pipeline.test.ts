import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi } from 'vitest';

const ROOT_DIR = process.cwd();

describe('Phase 10 — Production Hardening & GitHub Actions CI/CD Pipeline', () => {
  it('package.json start script binds to $PORT with 3001 fallback for Railway compatibility', () => {
    const pkgPath = path.join(ROOT_DIR, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

    expect(pkg.scripts?.start).toBeDefined();
    expect(pkg.scripts.start).toContain('${PORT:-3001}');
  });

  it('prisma/seed.ts skips fallback role and dev user creation when NODE_ENV === production', () => {
    const seedPath = path.join(ROOT_DIR, 'prisma/seed.ts');
    const seedSource = fs.readFileSync(seedPath, 'utf8');

    expect(seedSource).toMatch(/NODE_ENV\s*!==\s*['"]production['"]/);
  });

  it('scripts/bootstrap-ci-crm-tables.mjs exists, targets only CRM reference tables idempotently, and skips when users exists', async () => {
    const scriptPath = path.join(ROOT_DIR, 'scripts/bootstrap-ci-crm-tables.mjs');
    expect(fs.existsSync(scriptPath)).toBe(true);

    const mod = await import(/* @vite-ignore */ scriptPath);
    expect(typeof mod.bootstrapCiCrmTables).toBe('function');
    expect(Array.isArray(mod.CI_CRM_TABLES_DDL)).toBe(true);
    expect(mod.CI_CRM_TABLES_DDL.length).toBeGreaterThanOrEqual(5);

    const joinedSql = mod.CI_CRM_TABLES_DDL.join('\n');
    expect(joinedSql).not.toMatch(/\b(DROP\s+(?:TABLE|INDEX|TYPE)|TRUNCATE|DELETE\s+FROM)\b/i);
    expect(joinedSql).not.toMatch(/\bhrm_/i);
    expect(joinedSql).toContain('CREATE TABLE IF NOT EXISTS "_prisma_migrations"');
    expect(joinedSql).toContain('CREATE TABLE IF NOT EXISTS "roles"');
    expect(joinedSql).toContain('CREATE TABLE IF NOT EXISTS "designations"');
    expect(joinedSql).toContain('CREATE TABLE IF NOT EXISTS "users"');
    expect(joinedSql).toContain('CREATE TABLE IF NOT EXISTS "permissions"');
    expect(joinedSql).toContain('CREATE TABLE IF NOT EXISTS "role_permissions"');
    expect(joinedSql).toContain('CREATE TABLE IF NOT EXISTS "allowed_ips"');

    // Existing DB (users & allowed_ips tables present) -> must skip DDL completely
    const existingDbClient = {
      $queryRawUnsafe: vi
        .fn()
        .mockResolvedValue([{ users_reg: 'users', ips_reg: 'allowed_ips' }]),
      $executeRawUnsafe: vi.fn(),
    };
    const skippedResult = await mod.bootstrapCiCrmTables(existingDbClient);
    expect(skippedResult.skipped).toBe(true);
    expect(existingDbClient.$executeRawUnsafe).not.toHaveBeenCalled();

    // Blank CI DB (users table absent) -> must execute DDL statements
    const emptyDbClient = {
      $queryRawUnsafe: vi.fn().mockResolvedValue([{ regclass: null }]),
      $executeRawUnsafe: vi.fn().mockResolvedValue(0),
    };
    const appliedResult = await mod.bootstrapCiCrmTables(emptyDbClient);
    expect(appliedResult.skipped).toBe(false);
    expect(emptyDbClient.$executeRawUnsafe).toHaveBeenCalledTimes(mod.CI_CRM_TABLES_DDL.length);
  });

  it('.github/workflows/deploy-railway.yml defines individual CI steps (without ci:quality) and deploys only to cb_hrm', () => {
    const workflowPath = path.join(ROOT_DIR, '.github/workflows/deploy-railway.yml');
    expect(fs.existsSync(workflowPath)).toBe(true);

    const workflow = fs.readFileSync(workflowPath, 'utf8');

    // Trigger branches
    expect(workflow).toContain('branches: [ main ]');

    // Individual steps matching cb_crm pattern (must NOT bundle via ci:quality)
    expect(workflow).not.toContain('ci:quality');
    expect(workflow).toContain('npm ci');
    expect(workflow).toContain('npm run lint');
    expect(workflow).toContain('npm run typecheck');
    expect(workflow).toContain('npm run db:verify-migrations');
    expect(workflow).toContain('npx prisma generate');
    expect(workflow).toContain('node scripts/bootstrap-ci-crm-tables.mjs');
    expect(workflow).toContain('npx prisma migrate deploy');
    expect(workflow).toContain('npm run db:seed');
    expect(workflow).toContain('npm run test:run');
    expect(workflow).toContain('npm run build');

    // Targeted Railway deployment
    expect(workflow).toContain("if: github.ref == 'refs/heads/main' && github.event_name == 'push'");
    expect(workflow).toContain('RAILWAY_TOKEN: ${{ secrets.RAILWAY_TOKEN }}');
    expect(workflow).toContain('npx @railway/cli@latest up --ci --service "cb_hrm"');
  });
});
