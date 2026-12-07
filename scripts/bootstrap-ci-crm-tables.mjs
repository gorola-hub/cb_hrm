import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { PrismaClient } from '@prisma/client';

/**
 * Minimal DDL for CRM-owned reference tables required ONLY when running
 * HRM migrations and integration tests against an empty CI PostgreSQL container.
 * In shared/production databases where `users` already exists, this script no-ops.
 */
export const CI_CRM_TABLES_DDL = [
  `CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id" VARCHAR(36) NOT NULL,
    "checksum" VARCHAR(64) NOT NULL,
    "finished_at" TIMESTAMPTZ,
    "migration_name" VARCHAR(255) NOT NULL,
    "logs" TEXT,
    "rolled_back_at" TIMESTAMPTZ,
    "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "applied_steps_count" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "_prisma_migrations_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE TABLE IF NOT EXISTS "roles" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "roles_name_key" ON "roles"("name")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "roles_code_key" ON "roles"("code")`,
  `CREATE TABLE IF NOT EXISTS "designations" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "designations_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "designations_name_key" ON "designations"("name")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "designations_code_key" ON "designations"("code")`,
  `CREATE TABLE IF NOT EXISTS "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "designationId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "empId" TEXT,
    "alias" TEXT,
    "dateOfJoining" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "users_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "users_designationId_fkey" FOREIGN KEY ("designationId") REFERENCES "designations"("id") ON DELETE SET NULL ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "users_email_key" ON "users"("email")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "users_empId_key" ON "users"("empId")`,
  `CREATE TABLE IF NOT EXISTS "permissions" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "permissions_code_key" ON "permissions"("code")`,
  `CREATE TABLE IF NOT EXISTS "role_permissions" (
    "id" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "permissionCode" TEXT NOT NULL,
    "isGranted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "role_permissions_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "role_permissions_permissionCode_fkey" FOREIGN KEY ("permissionCode") REFERENCES "permissions"("code") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "role_permissions_roleId_permissionCode_key" ON "role_permissions"("roleId", "permissionCode")`,
  `CREATE TABLE IF NOT EXISTS "allowed_ips" (
    "id" TEXT NOT NULL,
    "ipAddress" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "allowed_ips_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "allowed_ips_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "allowed_ips_ipAddress_idx" ON "allowed_ips"("ipAddress")`,
  `CREATE INDEX IF NOT EXISTS "allowed_ips_isActive_idx" ON "allowed_ips"("isActive")`,
];

/**
 * Bootstraps read-only CRM reference tables in an empty CI database.
 * Immediately exits as a no-op if the `users` table already exists.
 */
export async function bootstrapCiCrmTables(prismaClient) {
  const result = await prismaClient.$queryRawUnsafe(
    `SELECT to_regclass('public.users')::text AS users_reg, to_regclass('public.allowed_ips')::text AS ips_reg`
  );
  const row = Array.isArray(result) ? result[0] : null;
  if (row?.users_reg && row?.ips_reg) {
    return { skipped: true, reason: 'users and allowed_ips tables already exist' };
  }

  for (const stmt of CI_CRM_TABLES_DDL) {
    await prismaClient.$executeRawUnsafe(stmt);
  }

  return { skipped: false, statementsExecuted: CI_CRM_TABLES_DDL.length };
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const prisma = new PrismaClient();
  try {
    const res = await bootstrapCiCrmTables(prisma);
    if (res.skipped) {
      console.log('ℹ️ CRM reference tables already exist — skipping CI bootstrap.');
    } else {
      console.log(`✅ Bootstrapped CI CRM reference tables (${res.statementsExecuted} statements).`);
    }
  } finally {
    await prisma.$disconnect();
  }
}
