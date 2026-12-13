// Applies db/migrations in order, one transaction each, and records them in
// journal.schema_migrations.
//
// The hosted database is shared with another application that owns Supabase's
// own migration history and refuses entries it does not know. Never run
// `supabase db push` from this repository.
//
//   npm run db:migrate                                  local stack
//   DATABASE_URL=... npm run db:migrate -- --hosted     shared hosted database
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import process from "node:process";
import console from "node:console";
import { URL } from "node:url";
import pg from "pg";

const url = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:57322/postgres";
const local = ["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname);
if (!local && !process.argv.includes("--hosted")) {
  console.error("Refusing: this is not a local database. Pass --hosted to migrate it.");
  process.exit(1);
}

const dir = new URL("../db/migrations/", import.meta.url);
const files = readdirSync(dir).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort();
const client = new pg.Client({ connectionString: url, ssl: local ? false : { rejectUnauthorized: !process.env.PGSSL_NO_VERIFY } });
await client.connect();
try {
  await client.query("select pg_advisory_lock(hashtext('journal.migrate'))");
  await client.query(`create schema if not exists journal;
    create table if not exists journal.schema_migrations (
      name text primary key, checksum text not null, applied_at timestamptz not null default now());
    alter table journal.schema_migrations enable row level security;
    revoke all on journal.schema_migrations from public, anon, authenticated;`);
  const { rows } = await client.query("select name, checksum from journal.schema_migrations");
  const applied = new Map(rows.map((r) => [r.name, r.checksum]));
  for (const name of files) {
    const sql = readFileSync(new URL(name, dir), "utf8");
    const checksum = createHash("sha256").update(sql).digest("hex");
    if (applied.has(name)) {
      if (applied.get(name) !== checksum) throw new Error(`${name} changed after it was applied. Add a new migration instead.`);
      continue;
    }
    await client.query("begin");
    try {
      await client.query(sql);
      await client.query("insert into journal.schema_migrations(name, checksum) values ($1, $2)", [name, checksum]);
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
    console.log(`Applied ${name}`);
  }
  await client.query("notify pgrst, 'reload schema'");
  console.log("Up to date.");
} catch (error) {
  console.error(`Migration failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
