// Proves that this schema can live beside the other application on the shared
// database. Starts a disposable Supabase stack, applies that application's
// migrations, snapshots its objects and migration history, applies ours, and
// compares. Then runs its own database tests. Nothing is written to its files.
//
//   node scripts/verify-shared-database.mjs /path/to/other-app
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import console from "node:console";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import pg from "pg";

const other = process.argv[2];
if (!other) throw new Error("Pass the other application's directory.");
const repo = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const work = mkdtempSync(path.join(tmpdir(), "shared-db-"));
const DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:58322/postgres";
const cli = path.join(repo, "node_modules/.bin/supabase");
const run = (command, args, env) => execFileSync(command, args, { cwd: work, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 2 ** 26, env: { ...process.env, ...env } });

const SNAPSHOT = `select kind, id, def from (
  select 'function' kind, p.oid::regprocedure::text id, pg_get_functiondef(p.oid) || coalesce(p.proacl::text,'') def
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and p.prokind='f'
  union all select 'relation', c.oid::regclass::text, c.relkind::text || c.relrowsecurity || coalesce(c.relacl::text,'')
    || coalesce((select string_agg(attname || format_type(atttypid, atttypmod) || attnotnull, ',' order by attnum) from pg_attribute where attrelid=c.oid and attnum>0),'')
    from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('public','private')
  union all select 'policy', schemaname||'.'||tablename||'.'||policyname, concat(cmd, roles, qual, with_check) from pg_policies where policyname not like 'journal_%' and schemaname <> 'journal'
  union all select 'trigger', t.tgrelid::regclass||'.'||t.tgname, pg_get_triggerdef(t.oid) from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace where not t.tgisinternal and n.nspname in ('public','private','auth','storage')
  union all select 'bucket', id, concat(public, file_size_limit, allowed_mime_types) from storage.buckets where id <> 'journal-media'
  union all select 'migration', version, '' from supabase_migrations.schema_migrations
) s order by 1, 2`;

try {
  cpSync(path.join(other, "supabase/migrations"), path.join(work, "supabase/migrations"), { recursive: true });
  cpSync(path.join(other, "supabase/tests/database"), path.join(work, "supabase/tests/database"), { recursive: true });
  const config = readFileSync(path.join(other, "supabase/config.toml"), "utf8")
    .replace(/^project_id.*$/m, 'project_id = "shared-db-check"')
    .replace(/^(port|shadow_port) = \d\d(\d+)$/gm, (_, key, rest) => `${key} = 58${rest}`);
  writeFileSync(path.join(work, "supabase/config.toml"), config);
  run(cli, ["start", "--workdir", work]);
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  const before = (await client.query(SNAPSHOT)).rows;
  console.log(run(process.execPath, [path.join(repo, "scripts/migrate.mjs")], { DATABASE_URL }).trim());
  const after = (await client.query(SNAPSHOT)).rows;
  assert.ok(before.length > 100);
  assert.deepEqual(after, before);
  console.log(`Unchanged: ${before.length} existing objects and migration records.`);

  // A journal user is a stranger to the other application.
  const { rows: open } = await client.query(`select count(*)::int tables from pg_policies where schemaname='public'`);
  await client.query("begin");
  const id = "cccccccc-0000-4000-8000-000000000003";
  await client.query("insert into auth.users(id,aud,role,email,email_confirmed_at,raw_app_meta_data) values ($1,'authenticated','authenticated','stranger@example.test',now(),'{\"provider\":\"google\"}')", [id]);
  const { rows: tables } = await client.query("select distinct format('%I.%I', schemaname, tablename) name from pg_policies where schemaname='public'");
  const { rows: calls } = await client.query(`select p.oid::regprocedure::text sig, p.proname, p.pronargs, p.pronargdefaults,
      (select coalesce(string_agg(format('null::%s', format_type(t, null)), ', ' order by o), '') from unnest(p.proargtypes) with ordinality a(t, o)) args
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and has_function_privilege('authenticated', p.oid, 'execute') and p.prokind='f'
      and not exists (select 1 from pg_depend d where d.objid=p.oid and d.deptype='e')`);
  await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: id, role: "authenticated", amr: [{ method: "oauth" }] })]);
  await client.query("set local role authenticated");
  for (const { name } of tables) assert.equal((await client.query(`select count(*)::int n from ${name}`)).rows[0].n, 0, name);
  let refused = 0;
  for (const call of calls) {
    await client.query("savepoint s");
    try {
      const { rows } = await client.query(`select * from public."${call.proname}"(${call.args})`);
      const empty = rows.every((row) => Object.values(row).every((v) => v === null || v === false));
      assert.ok(empty, `${call.sig} returned data to a stranger`);
    } catch (error) {
      if (error.code === "ERR_ASSERTION") throw error;
      assert.equal(error.code, "42501", `${call.sig}: ${error.message}`);
      refused += 1;
    }
    await client.query("rollback to savepoint s");
  }
  await client.query("rollback");
  console.log(`Stranger: 0 rows from ${tables.length} tables (${open[0].tables} policies); ${refused} of ${calls.length} functions refuse, the rest return nothing.`);
  await client.end();

  const result = run(cli, ["test", "db", "--workdir", work]);
  console.log(result.split("\n").filter((line) => /^(Files|Result)/.test(line)).join("\n"));
} catch (error) {
  console.error(error.stdout?.slice(-3000) ?? "", error.stderr?.slice(-1500) ?? "", error.message.slice(0, 1500));
  process.exitCode = 1;
} finally {
  try { run(cli, ["stop", "--no-backup", "--workdir", work]); } catch { /* already stopped */ }
  rmSync(work, { recursive: true, force: true });
}
