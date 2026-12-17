// Runs the migrations and seed against a throwaway in-memory Postgres (PGlite)
// to catch mistakes before they reach Supabase. Run with: npm run db:check
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const db = new PGlite();

// Minimal stand-ins for what Supabase provides.
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
`);

const migrations = readdirSync(path.join(root, "supabase/migrations")).sort();
for (const file of migrations) {
  await db.exec(readFileSync(path.join(root, "supabase/migrations", file), "utf8"));
  console.log(`ok  ${file}`);
}
await db.exec(readFileSync(path.join(root, "supabase/seed.sql"), "utf8"));
// The seed must be safe to run twice.
await db.exec(readFileSync(path.join(root, "supabase/seed.sql"), "utf8"));
console.log("ok  seed.sql (ran twice)");

const count = async (t) => (await db.query(`select count(*)::int as n from ${t}`)).rows[0].n;
for (const t of ["terpenes", "effects", "activities", "terpene_effects", "effect_activities", "strains"]) {
  console.log(`    ${t}: ${await count(`public.${t}`)}`);
}

// Behaviour checks.
const fail = (msg) => { console.error(`FAIL ${msg}`); process.exitCode = 1; };
const expectError = async (sql, label) => {
  try { await db.exec(sql); fail(`${label} should have been refused`); }
  catch { console.log(`ok  refused: ${label}`); }
};

const a = "00000000-0000-0000-0000-00000000000a";
const b = "00000000-0000-0000-0000-00000000000b";
await db.exec(`insert into auth.users values ('${a}'), ('${b}');`);
await db.exec(`insert into public.profiles (id, username, display_name, birthday) values
  ('${a}', 'sesh_jt', 'JT', '1990-01-01'), ('${b}', 'friend', 'Friend', '1995-06-01');`);
await db.exec(`insert into auth.users values ('00000000-0000-0000-0000-00000000000c')`);
await expectError(
  `insert into public.profiles (id, username, display_name, birthday)
   values ('00000000-0000-0000-0000-00000000000c', 'kid', 'Kid', current_date - interval '20 years');`,
  "profile under 21",
);
await db.exec(`insert into auth.users values ('00000000-0000-0000-0000-00000000000d')`);
await expectError(`insert into public.profiles (id, username, display_name, birthday) values ('00000000-0000-0000-0000-00000000000d', 'SESH_JT', 'x', '1990-01-01')`, "duplicate username (any case)");
await expectError(
  `insert into public.profile_picks (user_id, kind, terpene_id, rank) values ('${a}', 'terpene', 1, 4)`,
  "4th terpene in Terpene Profile",
);
await db.exec(`insert into public.friendships (requester_id, addressee_id) values ('${a}', '${b}')`);
await expectError(`insert into public.friendships (requester_id, addressee_id) values ('${b}', '${a}')`, "second friendship for same pair");

// List To Try is cleared when the strain is logged.
await db.exec(`insert into public.try_list (user_id, strain_id) values ('${a}', 1)`);
await db.exec(`insert into public.strain_logs (user_id, strain_id, hearts) values ('${a}', 1, 5)`);
if ((await count("public.try_list")) !== 0) fail("logging a strain should remove it from List To Try");
else console.log("ok  logging a strain removes it from List To Try");

// Access rules: a signed-in user can't write someone else's log or read birthdays.
await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${b}', false);`);
await expectError(`insert into public.strain_logs (user_id, strain_id) values ('${a}', 2)`, "logging as another user");
await expectError(`select birthday from public.profiles`, "reading birthdays");
const visible = (await db.query(`select username from public.profiles order by username`)).rows.length;
if (visible !== 2) fail(`signed-in user should see 2 profiles, saw ${visible}`);
else console.log("ok  signed-in users can see profiles");
await db.exec(`insert into public.joint_points (giver_id, log_id) values ('${b}', 1)`);
console.log("ok  giving a Joint Point to a friend's log");
await db.exec(`reset role;`);

await db.close();
if (process.exitCode) console.error("Database check failed.");
else console.log("Database check passed.");
