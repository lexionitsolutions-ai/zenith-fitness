// Preview by default. --apply commits only the migration after all fixture tests
// have been rolled back. Requires the existing maintenance DIRECT_URL.
const { loadEnvConfig } = require('@next/env');
const { PrismaClient } = require('@prisma/client');
const { readFileSync } = require('node:fs');
const { createHash, randomUUID } = require('node:crypto');
const path = require('node:path');
const statements = require('./sql-statements.cjs');
loadEnvConfig(process.cwd());
if (!process.env.DIRECT_URL) throw new Error('DIRECT_URL is required for database maintenance');
const url = new URL(process.env.DIRECT_URL);
url.searchParams.set('schema', 'zenith_app');
const db = new PrismaClient({ datasources: { db: { url: url.toString() } } });
const migrationName = '20261122010000_member_primary_login_phone';
const migration = readFileSync(path.join(__dirname, '../prisma/migrations', migrationName, 'migration.sql'), 'utf8');
const previewRollback = new Error('Verified preview rollback');

async function main() {
  const apply = process.argv.includes('--apply');
  try {
    await db.$transaction(async tx => {
      const installed = await tx.$queryRaw`SELECT migration_name FROM zenith_app._prisma_migrations WHERE migration_name=${migrationName} AND finished_at IS NOT NULL AND rolled_back_at IS NULL`;
      if (installed.length) throw new Error('Migration is already installed');
      for (const sql of statements(migration)) await tx.$executeRawUnsafe(sql);
      for (const file of ['member-primary-login-phone.sql', 'management-sync.sql']) {
        await tx.$executeRawUnsafe('SAVEPOINT phone_login_fixtures');
        const test = readFileSync(path.join(__dirname, '../prisma/tests', file), 'utf8');
        // The SQL files are also runnable standalone. The outer transaction here
        // owns rollback; execute their DO blocks inside a disposable savepoint.
        const checks = statements(test).filter(sql => !/^(?:\s|--[^\n]*\n)*(?:BEGIN|ROLLBACK)\s*;\s*$/i.test(sql));
        for (const sql of checks) await tx.$executeRawUnsafe(sql);
        await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT phone_login_fixtures');
        await tx.$executeRawUnsafe('RELEASE SAVEPOINT phone_login_fixtures');
        console.log(`PASS: ${file}; all fixtures rolled back`);
      }
      if (!apply) throw previewRollback;
      const checksum = createHash('sha256').update(migration).digest('hex');
      const id = randomUUID();
      await tx.$executeRaw`INSERT INTO zenith_app._prisma_migrations (id,checksum,finished_at,migration_name,started_at,applied_steps_count) VALUES (${id},${checksum},now(),${migrationName},now(),1)`;
    }, { timeout: 60000, maxWait: 15000 });
    console.log('APPLIED: member contact corrections now replace primary login and revoke old login aliases.');
  } catch (error) {
    if (error !== previewRollback) throw error;
    console.log('VERIFIED: migration and both test suites passed; preview rolled back without persistent changes.');
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => db.$disconnect());
