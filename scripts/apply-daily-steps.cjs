// Preview by default. --apply installs only the daily-steps migration.
// Uses the same maintenance connection and Prisma history as other app repairs.
const { loadEnvConfig } = require('@next/env');
const { PrismaClient } = require('@prisma/client');
const { readFileSync } = require('node:fs');
const { createHash, randomUUID } = require('node:crypto');
const path = require('node:path');
const statements = require('./sql-statements.cjs');
loadEnvConfig(process.cwd());

if (!process.env.DIRECT_URL || !process.env.DATABASE_URL) throw new Error('DIRECT_URL and DATABASE_URL are required.');
const runtimeUrl = new URL(process.env.DATABASE_URL);
const maintenanceUrl = new URL(process.env.DIRECT_URL);
const schema = runtimeUrl.searchParams.get('schema') || 'public';
if (schema !== 'zenith_app') throw new Error('Expected the private zenith_app schema.');
maintenanceUrl.searchParams.set('schema', schema);
const maintenance = new PrismaClient({ datasources: { db: { url: maintenanceUrl.toString() } } });
const runtime = new PrismaClient({ datasources: { db: { url: runtimeUrl.toString() } } });
const migrationName = '20261130010000_daily_steps';
const sql = readFileSync(path.join(__dirname, '../prisma/migrations', migrationName, 'migration.sql'), 'utf8');
const checksum = createHash('sha256').update(sql).digest('hex');

async function state(db) {
  const [result] = await db.$queryRaw`SELECT current_schema() AS schema,
    EXISTS(SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid
      JOIN pg_namespace n ON n.oid=t.typnamespace
      WHERE n.nspname='zenith_app' AND t.typname='PointTransactionType' AND e.enumlabel='STEP_ACTIVITY') AS enum_ready,
    to_regclass('zenith_app."MemberStepDay"') IS NOT NULL AS steps_ready,
    to_regclass('zenith_app."MemberVacation"') IS NOT NULL AS vacations_ready,
    to_regclass('zenith_app."PointTransaction_memberId_businessDate_transactionType_idx"') IS NOT NULL AS index_ready`;
  const history = await db.$queryRaw`SELECT checksum FROM zenith_app._prisma_migrations
    WHERE migration_name=${migrationName} AND finished_at IS NOT NULL AND rolled_back_at IS NULL`;
  return { ...result, recorded: history.length > 0, checksum_matches: history.length ? history[0].checksum === checksum : null };
}

async function main() {
  const before = await state(maintenance);
  console.log(JSON.stringify({ before }));
  if (before.schema !== schema) throw new Error('Maintenance connection has the wrong schema.');
  if (!process.argv.includes('--apply')) return;
  if (before.recorded && !before.checksum_matches) throw new Error('Installed migration checksum differs; inspect before continuing.');
  if (!before.recorded) {
    // Refuse partial installation rather than hiding an unexpected shape with
    // CREATE IF NOT EXISTS. Every missing object is installed atomically.
    if (before.steps_ready || before.vacations_ready || before.index_ready) throw new Error('Partial installation detected; inspect existing objects first.');
    await maintenance.$transaction(async tx => {
      await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '5s'");
      for (const statement of statements(sql)) await tx.$executeRawUnsafe(statement);
      await tx.$executeRaw`INSERT INTO zenith_app._prisma_migrations
        (id,checksum,finished_at,migration_name,started_at,applied_steps_count)
        VALUES (${randomUUID()},${checksum},now(),${migrationName},now(),1)`;
    }, { timeout: 60000, maxWait: 15000 });
  }
  const after = await state(maintenance);
  if (!after.enum_ready || !after.steps_ready || !after.vacations_ready || !after.index_ready || !after.recorded) throw new Error('Migration verification failed.');

  // Read through the restricted app role too, exercising the enum filter that
  // crashed the dashboard and verifying the new table grants without writing
  // or printing member data.
  await runtime.pointTransaction.findMany({ where: { transactionType: { in: ['DAILY_VISIT', 'STEP_ACTIVITY'] } }, select: { id: true }, take: 1 });
  await runtime.memberStepDay.findMany({ select: { memberId: true }, take: 1 });
  await runtime.memberVacation.findMany({ select: { id: true }, take: 1 });
  console.log(JSON.stringify({ after, runtime_enum_query: 'passed', runtime_step_tables: 'passed' }));
}

main().catch(error => {
  // Prisma connection errors can contain connection details; report only a
  // sanitized summary and never log the loaded environment or connection URL.
  console.error(error.message.replace(/postgres(?:ql)?:\/\/[^\s"']+/g, '[database URL redacted]'));
  process.exitCode = 1;
}).finally(async () => { await Promise.all([maintenance.$disconnect(), runtime.$disconnect()]); });
