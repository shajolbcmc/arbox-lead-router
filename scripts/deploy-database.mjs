import { spawnSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const npxCommand = process.platform === 'win32' ? 'npx.cmd' : 'npx';

function runPrisma(args) {
  const result = spawnSync(npxCommand, ['prisma', ...args], {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'inherit',
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(`Prisma command failed: prisma ${args.join(' ')}`);
  }
}

async function tableExists(tableName) {
  const rows = await prisma.$queryRaw`
    SELECT EXISTS (
      SELECT 1
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = ${tableName}
    ) AS "exists"
  `;

  return rows[0]?.exists === true;
}

async function columnExists(tableName, columnName) {
  const rows = await prisma.$queryRaw`
    SELECT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = ${tableName}
        AND column_name = ${columnName}
    ) AS "exists"
  `;

  return rows[0]?.exists === true;
}

async function migrationIsApplied(migrationName) {
  if (!(await tableExists('_prisma_migrations'))) {
    return false;
  }

  const rows = await prisma.$queryRaw`
    SELECT EXISTS (
      SELECT 1
      FROM "_prisma_migrations"
      WHERE "migration_name" = ${migrationName}
        AND "finished_at" IS NOT NULL
        AND "rolled_back_at" IS NULL
    ) AS "exists"
  `;

  return rows[0]?.exists === true;
}

async function verifyCoreSchema() {
  const requiredTables = [
    'Lead',
    'Branch',
    'RoutingRule',
    'AppSetting',
    'LeadEventLog',
  ];

  const missingTables = [];
  for (const tableName of requiredTables) {
    if (!(await tableExists(tableName))) {
      missingTables.push(tableName);
    }
  }

  if (missingTables.length > 0) {
    throw new Error(
      `Cannot baseline the existing database because required tables are missing: ${missingTables.join(', ')}`,
    );
  }
}

async function routingDestinationSchemaExists() {
  const requiredColumns = [
    ['RoutingRule', 'assigneeId'],
    ['RoutingRule', 'assigneeName'],
    ['RoutingRule', 'sourceId'],
    ['RoutingRule', 'sourceName'],
    ['RoutingRule', 'statusId'],
    ['RoutingRule', 'statusName'],
    ['RoutingRule', 'campaignOverride'],
    ['RoutingRule', 'commentOverride'],
    ['Lead', 'resolvedAssigneeId'],
    ['Lead', 'resolvedAssigneeName'],
    ['Lead', 'resolvedSourceId'],
    ['Lead', 'resolvedSourceName'],
    ['Lead', 'resolvedStatusId'],
    ['Lead', 'resolvedStatusName'],
    ['Lead', 'routingRuleName'],
    ['Lead', 'resolvedCampaign'],
    ['Lead', 'resolvedComment'],
  ];

  for (const [tableName, columnName] of requiredColumns) {
    if (!(await columnExists(tableName, columnName))) {
      return false;
    }
  }

  return true;
}

async function baselineExistingDatabase() {
  const initialMigration = '20250628_init';
  const routingMigration = '20260727_routing_destinations';

  if (!(await migrationIsApplied(initialMigration))) {
    await verifyCoreSchema();
    console.log(`Recording existing schema as migration ${initialMigration}.`);
    runPrisma(['migrate', 'resolve', '--applied', initialMigration]);
  }

  if (!(await migrationIsApplied(routingMigration))) {
    if (await routingDestinationSchemaExists()) {
      console.log(`Recording existing routing schema as migration ${routingMigration}.`);
      runPrisma(['migrate', 'resolve', '--applied', routingMigration]);
    } else {
      console.log(`Migration ${routingMigration} is pending and will be applied normally.`);
    }
  }
}

try {
  await baselineExistingDatabase();
} finally {
  await prisma.$disconnect();
}

runPrisma(['migrate', 'deploy']);
