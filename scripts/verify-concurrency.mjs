// Twelve first entries at once, on separate connections, must plant one flower
// and grow it once. Local database only.
import assert from "node:assert/strict";
import console from "node:console";
import { randomUUID } from "node:crypto";
import pg from "pg";

const connectionString = "postgresql://postgres:postgres@127.0.0.1:57322/postgres";
const pool = new pg.Pool({ connectionString, max: 12 });
const user = randomUUID();
try {
  await pool.query("insert into auth.users(id, aud, role, email) values ($1, 'authenticated', 'authenticated', $2)", [user, `${user}@example.test`]);
  await pool.query("insert into journal.gardens(user_id) values ($1)", [user]);
  const write = (id) => pool.query("select journal.write_entry_at($1, now(), $2, 'rose', '{\"text\":\"x\"}', null) r", [user, id]);
  await Promise.all(Array.from({ length: 12 }, () => write(randomUUID())));
  const retry = randomUUID();
  await Promise.all(Array.from({ length: 12 }, () => write(retry)));
  const { rows } = await pool.query("select (select count(*)::int from journal.plants where user_id=$1) plants, (select max(growth)::int from journal.plants where user_id=$1) growth, (select count(*)::int from journal.entries where user_id=$1) entries", [user]);
  assert.deepEqual(rows[0], { plants: 1, growth: 1, entries: 13 });
  console.log("Concurrent writes: ok");
} finally {
  await pool.query("delete from auth.users where id = $1", [user]);
  await pool.end();
}
