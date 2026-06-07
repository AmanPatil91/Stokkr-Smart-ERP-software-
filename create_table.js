const { Client } = require('pg');
require('dotenv').config({ path: '.env.local' });

async function main() {
  const client = new Client({
    connectionString: process.env.DIRECT_URL || process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('Connected to DB');

    await client.query(`
      CREATE TABLE IF NOT EXISTS "public"."AuditLog" (
        "id" TEXT NOT NULL,
        "user_id" TEXT,
        "user_email" TEXT,
        "role" TEXT,
        "action" TEXT NOT NULL,
        "module" TEXT NOT NULL,
        "entity_id" TEXT,
        "description" TEXT NOT NULL,
        "old_data" JSONB,
        "new_data" JSONB,
        "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
      );
    `);
    console.log('Created table');

    await client.query(`CREATE INDEX IF NOT EXISTS "AuditLog_user_id_idx" ON "public"."AuditLog"("user_id");`);
    await client.query(`CREATE INDEX IF NOT EXISTS "AuditLog_module_idx" ON "public"."AuditLog"("module");`);
    await client.query(`CREATE INDEX IF NOT EXISTS "AuditLog_created_at_idx" ON "public"."AuditLog"("created_at");`);
    console.log('Created indexes');

  } catch (err) {
    console.error('Error:', err);
  } finally {
    await client.end();
  }
}

main();
