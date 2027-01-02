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
  create role anon; create role authenticated; create role supabase_auth_admin;
  create schema auth;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb not null default '{}', email_confirmed_at timestamptz);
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
// The older checks below make accounts freely; the invite checks at the end switch this back on.
await db.exec(`update public.invite_settings set invite_only = false`);
await db.exec(readFileSync(path.join(root, "supabase/seed.sql"), "utf8"));
// The seed must be safe to run twice.
await db.exec(readFileSync(path.join(root, "supabase/seed.sql"), "utf8"));
console.log("ok  seed.sql (ran twice)");
// Re-running the seed replaces links from an older map (Uplifting used to mean Euphoric).
await db.exec(`insert into public.terpene_effects (terpene_id, effect_id)
  select t.id, e.id from public.terpenes t, public.effects e
  where t.name = 'Terpinolene' and e.name = 'Euphoric' on conflict do nothing`);
await db.exec(`insert into public.strains (name) values ('Original Haze')`);
await db.exec(readFileSync(path.join(root, "supabase/seed.sql"), "utf8"));
if ((await db.query(`select 1 from public.strains where name = 'Original Haze'`)).rows.length) {
  console.error("FAIL re-running the seed should remove strain names taken out of the list");
  process.exitCode = 1;
}
const terpinolene = (await db.query(`select e.name from public.terpene_effects te
  join public.terpenes t on t.id = te.terpene_id join public.effects e on e.id = te.effect_id
  where t.name = 'Terpinolene' order by e.name`)).rows.map((r) => r.name).join(", ");
if (terpinolene !== "Focused, Happy, Uplifted") {
  console.error(`FAIL Terpinolene should be Focused, Happy, Uplifted, got ${terpinolene}`);
  process.exitCode = 1;
}

const count = async (t) => (await db.query(`select count(*)::int as n from ${t}`)).rows[0].n;
for (const t of ["terpenes", "effects", "activities", "avatars", "terpene_effects", "effect_activities", "strains", "dispensaries"]) {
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
const signUp = (id, username, birthday) =>
  `insert into auth.users (id, raw_user_meta_data) values ('${id}',
   '{"username": "${username}", "display_name": "${username}", "birthday": "${birthday}"}')`;

// Signing up creates the profile automatically.
await db.exec(signUp(a, "sesh_jt", "1990-01-01"));
await db.exec(signUp(b, "friend", "1995-06-01"));
if ((await count("public.profiles")) !== 2) fail("sign-up should create a profile");
else console.log("ok  sign-up creates a profile");
const kidBirthday = (await db.query(`select (current_date - interval '20 years')::date::text as d`)).rows[0].d;
await expectError(signUp("00000000-0000-0000-0000-00000000000c", "kid", kidBirthday), "sign-up under 21");
await expectError(signUp("00000000-0000-0000-0000-00000000000d", "SESH_JT", "1990-01-01"), "duplicate username (any case)");
const avail = (await db.query(`select public.username_available('Sesh_JT') as taken, public.username_available('newbie') as free`)).rows[0];
if (avail.taken !== false || avail.free !== true) fail("username_available gave the wrong answer");
else console.log("ok  username check");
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

const id = async (table, name) =>
  (await db.query(`select id from public.${table} where name = $1`, [name])).rows[0].id;
const sleepy = await id("effects", "Sleepy");
const relax = await id("effects", "Relax");
const myrcene = await id("terpenes", "Myrcene");
const limonene = await id("terpenes", "Limonene");
const chill = await id("activities", "Chill");

// Access rules and onboarding, as a signed-in user.
await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${b}', false);`);
await expectError(`insert into public.strain_logs (user_id, strain_id) values ('${a}', 2)`, "logging as another user");
await expectError(`select birthday from public.profiles`, "reading birthdays");
const visible = (await db.query(`select username from public.profiles order by username`)).rows.length;
if (visible !== 2) fail(`signed-in user should see 2 profiles, saw ${visible}`);
else console.log("ok  signed-in users can see profiles");
await db.exec(`insert into public.joint_points (giver_id, log_id) values ('${b}', 1)`);
console.log("ok  giving a Joint Point to a friend's log");

await expectError(`select public.save_onboarding('{1,2,3,4}', '{${relax}}', '{}', '{}', null)`, "onboarding with 4 terpenes");

// Skipping terpenes builds the Terpene Profile from effects.
await db.exec(`select public.save_onboarding('{}', '{${sleepy},${relax}}', '{${chill}}', '{}', 1)`);
const derived = (await db.query(
  `select t.name, p.rank, p.source from public.profile_picks p join public.terpenes t on t.id = p.terpene_id
   where p.user_id = '${b}' and p.kind = 'terpene' order by p.rank`)).rows;
if (derived.length !== 3 || derived[0].name !== "Myrcene" || derived.some((r) => r.source !== "from_effects")) {
  fail(`Terpene Profile from effects was wrong: ${JSON.stringify(derived)}`);
} else {
  console.log(`ok  Terpene Profile from Sleepy + Relax: ${derived.map((r) => r.name).join(", ")}`);
}
const me = (await db.query(`select avatar_id, onboarded_at from public.profiles where id = '${b}'`)).rows[0];
if (me.avatar_id !== 1 || !me.onboarded_at) fail("onboarding should set the avatar and finish onboarding");
else console.log("ok  onboarding saves avatar and marks the profile finished");

// Picking terpenes keeps them, and saving again replaces the old picks.
await db.exec(`select public.save_onboarding('{${limonene},${myrcene}}', '{${relax}}', '{}', '{}', 2)`);
const picks = (await db.query(
  `select kind, count(*)::int as n from public.profile_picks where user_id = '${b}' group by kind order by kind`)).rows;
const summary = Object.fromEntries(picks.map((r) => [r.kind, r.n]));
if (summary.terpene !== 2 || summary.effect !== 1 || summary.activity || summary.favorite_strain) {
  fail(`re-saving onboarding should replace picks: ${JSON.stringify(summary)}`);
} else console.log("ok  picked terpenes are kept and re-saving replaces old picks");

const popular = (await db.query(`select name from public.popular_strains(6)`)).rows.map((r) => r.name);
if (popular[0] !== (await db.query(`select name from public.strains where id = 1`)).rows[0].name || popular.length !== 6) {
  fail(`popular_strains should lead with this week's logged strain: ${popular}`);
} else console.log(`ok  Popular This Week: ${popular.join(", ")}`);
// Profile page: learned terpenes and earned favorite strains.
const linalool = await id("terpenes", "Linalool");
await db.exec(`select public.save_onboarding('{${limonene},${myrcene}}', '{${relax}}', '{}', '{3,4}', 2)`);
for (const [day, note] of [["2026-01-01", "first"], ["2026-02-01", "so good"]]) {
  const log = (await db.query(
    `insert into public.strain_logs (user_id, strain_id, hearts, logged_on, notes, type)
     values ('${b}', 5, 5, '${day}', '${note}', 'hybrid') returning id`)).rows[0].id;
  await db.exec(`insert into public.log_tags (log_id, kind, terpene_id) values (${log}, 'terpene', ${linalool})`);
}
const terps = (await db.query(`select name, source from public.profile_terpenes('${b}')`)).rows;
if (terps.map((t) => t.name).join(",") !== "Linalool,Limonene,Myrcene" || terps[0].source !== "learned") {
  fail(`profile terpenes should put learned Linalool first: ${JSON.stringify(terps)}`);
} else console.log(`ok  Terpene Profile learns from 5-heart logs: ${terps.map((t) => t.name).join(", ")}`);
const favs = (await db.query(`select strain_id, source, notes, terpenes from public.profile_favorite_strains('${b}')`)).rows;
// Starred (picked) favorites come first, then ones earned from repeated 5-heart logs.
if (favs.map((f) => `${f.strain_id}:${f.source}`).join(",") !== "3:picked,4:picked,5:earned" || favs[2].notes !== "so good"
  || favs[2].terpenes[0] !== "Linalool") {
  fail(`favorite strains should be starred first, then earned: ${JSON.stringify(favs)}`);
} else console.log("ok  favorite strains: starred first, then earned (with latest log)");
await db.exec(`update public.profiles set display_name = 'New Name', username = 'friend.2' where id = '${b}'`);
await db.exec(`update public.profiles set display_name = 'Hacked' where id = '${a}'`);
const names = (await db.query(`select display_name from public.profiles order by username`)).rows.map((r) => r.display_name);
if (names.includes("Hacked") || !names.includes("New Name")) fail(`profile edits: ${names}`);
else console.log("ok  users can edit only their own profile");
// Strain Journal.
const blueDream = (await db.query(`select id from public.strains where name = 'Blue Dream'`)).rows[0].id;
const added = (await db.query(`select public.add_strain('  blue   dream ') as a, public.add_strain('Brand New Kush') as b`)).rows[0];
if (String(added.a) !== String(blueDream) || !added.b) fail("add_strain should reuse names and add new ones");
else console.log("ok  adding a strain reuses existing names");
const save = (entry, brand, hearts, terps) => db.query(
  `select public.save_strain_log(${entry}, ${blueDream}, '2026-12-01', 'hybrid', ${brand ? `'${brand}'` : "null"}, null, null, null,
    ${hearts}::smallint, 'tasty', '{${terps}}', '{${relax}}', '{${chill}}') as id`);
const entry = (await save("null", "Cookies", 5, `${myrcene},${limonene}`)).rows[0].id;
const stCount = async (brand) => (await db.query(
  `select coalesce(sum(log_count), 0)::int as n from public.strain_terpenes where strain_id = ${blueDream}
   and brand is not distinct from ${brand ? `'${brand}'` : "null"}`)).rows[0].n;
if ((await stCount("Cookies")) !== 2) fail("logging terpenes should count them for the strain and brand");
await save(entry, "Jeeter", 4, `${myrcene}`);
if ((await stCount("Cookies")) !== 0 || (await stCount("Jeeter")) !== 1) fail("editing an entry should move terpene counts");
else console.log("ok  logged terpenes count per strain and brand, and edits move them");
await expectError(`select public.save_strain_log(null, ${blueDream}, null, null, null, null, null, null, 6::smallint, null, '{}', '{}', '{}')`, "6 hearts");
await db.exec(`delete from public.strain_logs where id = ${entry}`);
if ((await stCount("Jeeter")) !== 0) fail("deleting an entry should remove its terpene counts");
else console.log("ok  deleting an entry removes its terpene counts");
await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${a}', false); set role authenticated;`);
const other = (await db.query(`select id from public.strain_logs where user_id = '${b}' limit 1`)).rows[0].id;
await expectError(`select public.save_strain_log(${other}, ${blueDream}, null, null, null, null, null, null, 5::smallint, null, '{}', '{}', '{}')`, "editing someone else's entry");
await expectError(`insert into public.strain_terpenes (strain_id, terpene_id) values (${blueDream}, 1)`, "writing strain terpenes directly");

// Up to 10 feelings, and smells saved cleanly.
const tenFeelings = (await db.query(`select array_agg(id) as a from (select id from public.effects order by id limit 11) e`)).rows[0].a;
const smelly = (await db.query(`select public.save_strain_log(null, ${blueDream}, null, null, null, null, null, null, 4::smallint, null,
  '{}', '{${tenFeelings.slice(0, 10).join(",")}}', '{}', array[' Citrus ', 'citrus', 'Pine', '']) as id`)).rows[0].id;
const sm = (await db.query(`select smells from public.strain_logs where id = ${smelly}`)).rows[0].smells;
if (JSON.stringify(sm) === '["Citrus","Pine"]') console.log("ok  10 feelings allowed; smells saved without repeats");
else fail(`smells should be Citrus, Pine, got ${JSON.stringify(sm)}`);
await expectError(`select public.save_strain_log(null, ${blueDream}, null, null, null, null, null, null, 4::smallint, null, '{}', '{${tenFeelings.join(",")}}', '{}')`, "11 feelings");

// Dispensaries: picking a licensed shop links to it; a new shop is added once and reused.
const shopLog = (name, city) => db.query(
  `select public.save_strain_log(null, ${blueDream}, null, null, null, '${name}', '${city}', 'NY', 4::smallint, null, '{}', '{}', '{}') as id`);
const linked = async (id) => (await db.query(`select d.name, d.source_id from public.strain_logs l
  join public.dispensaries d on d.id = l.dispensary_id where l.id = ${id}`)).rows[0];
const buzzy = await linked((await shopLog("Buzzy NY", "Brooklyn")).rows[0].id);
if (buzzy?.source_id?.startsWith("ny-ocm:")) console.log("ok  logging Buzzy NY links to the licensed shop");
else fail(`logging Buzzy NY should link to the licensed shop, got ${JSON.stringify(buzzy)}`);
const n1 = await linked((await shopLog("Corner Weed Spot", "Albany")).rows[0].id);
const n2 = await linked((await shopLog("corner weed spot", "albany")).rows[0].id);
const added2 = (await db.query(`select count(*)::int as n from public.dispensaries where lower(name) = 'corner weed spot'`)).rows[0].n;
if (n1 && !n1.source_id && n2 && added2 === 1) console.log("ok  a shop people type in is added once and reused");
else fail(`new shops should be added once, got ${added2}`);
await expectError(`insert into public.dispensaries (name) values ('Fake Shop')`, "adding dispensaries directly");
if ((await db.query(`select count(*)::int as n from public.dispensaries`)).rows[0].n < 700) fail("signed-in users should see the dispensary list");
await db.exec(`reset role;`);

// Friends.
const c = "00000000-0000-0000-0000-00000000000c";
await db.exec(`reset role;`);
await db.exec(signUp(c, "pal", "1992-02-02"));
const as = (id) => db.exec(`reset role; select set_config('request.jwt.claim.sub', '${id}', false); set role authenticated;`);
const one = async (sql) => Object.values((await db.query(sql)).rows[0] ?? { v: null })[0];
const uname = async (id) => (await db.query(`select username from public.profiles where id = '${id}'`)).rows[0].username;
const [aName, bName, cName] = [await uname(a), await uname(b), await uname(c)];
await db.exec(`delete from public.friendships`);
await as(a);
const sent = await one(`select public.send_friend_request('${bName}')`);
const again = await one(`select public.send_friend_request('${bName}')`);
if (sent === "sent" && again === "already_sent") console.log("ok  friend requests send once");
else fail(`friend request should send once, got ${sent}, ${again}`);
await db.exec(`update public.friendships set status = 'accepted' where requester_id = '${a}'`);
if ((await one(`select status::text from public.friendships where requester_id = '${a}'`)) !== "pending") fail("a request should stay pending until the other person accepts");
await as(b);
const incoming = (await db.query(`select relation from public.my_friends()`)).rows.map((r) => r.relation).join();
const accepted = await one(`select public.send_friend_request('${aName.toUpperCase()}')`);
if (incoming === "incoming" && accepted === "accepted") console.log("ok  asking someone who asked you accepts their request");
else fail(`expected incoming then accepted, got ${incoming}, ${accepted}`);
await db.exec(`select public.touch_presence()`);
await db.query(`select public.save_strain_log(null, ${blueDream}, current_date, 'hybrid', null, null, null, null, 5::smallint, 'so good',
  '{${myrcene}}', '{}', '{}')`);
await as(a);
const fr = (await db.query(`select username, relation, online from public.my_friends()`)).rows[0];
if (fr?.relation === "friend" && fr.online === true) console.log("ok  friends list shows friends and who is online");
else fail(`friends list wrong: ${JSON.stringify(fr)}`);
const circle = (await db.query(`select (card).username, (card).strain_name, (card).notes from public.my_circle()`)).rows;
if (circle.some((r) => r.username === bName && r.notes === "so good")) console.log("ok  My Circle shows friends' recent logs");
else fail(`My Circle should show friend's log, got ${JSON.stringify(circle)}`);
await as(c);
await db.exec(`select public.send_friend_request('${bName}')`);
if ((await db.query(`select 1 from public.user_presence where user_id = '${b}'`)).rows.length) fail("non-friends should not see when you were online");
else console.log("ok  only friends see online status");
await as(b);
await db.exec(`select public.send_friend_request('${cName}')`);
await as(a);
const sug = (await db.query(`select username, mutual_friend, reason from public.suggested_friends()`)).rows;
const bDisplay = (await db.query(`select display_name from public.profiles where id = '${b}'`)).rows[0].display_name;
if (sug[0]?.username === cName && sug[0].mutual_friend === bDisplay && !sug.some((r) => r.username === bName))
  console.log("ok  suggested friends start with friends of friends, never current friends");
else fail(`suggested friends wrong: ${JSON.stringify(sug)}`);
if ((await one(`select public.friendship_with('${c}')`)) !== "none" || (await one(`select public.friendship_with('${b}')`)) !== "friend")
  fail("friendship_with should report none / friend");
await db.exec(`reset role;`);

// Feed and Joint Points.
await as(a);
const sotw = (await db.query(`select name, users, logs from public.strain_of_the_week()`)).rows[0];
if (sotw?.name === "Blue Dream" && sotw.logs >= 2) console.log(`ok  Strain of the Week: ${sotw.name} (${sotw.logs} logs this week)`);
else fail(`Strain of the Week should be Blue Dream, got ${JSON.stringify(sotw)}`);
const bLog = (await db.query(`select id from public.strain_logs where user_id = '${b}' and notes = 'so good' order by id desc limit 1`)).rows[0].id;
const aLog = (await db.query(`select id from public.strain_logs where user_id = '${a}' limit 1`)).rows[0].id;
await db.exec(`insert into public.joint_points (giver_id, log_id) values ('${a}', ${bLog})`);
await expectError(`insert into public.joint_points (giver_id, log_id) values ('${a}', ${aLog})`, "a Joint Point on your own log");
await expectError(`insert into public.joint_points (giver_id, log_id) values ('${b}', ${aLog})`, "a Joint Point given as someone else");
const card = (await db.query(`select joint_points, given_by_me from public.log_cards where log_id = ${bLog}`)).rows[0];
const tally = (await db.query(`select sent, received from public.joint_point_tally('${b}')`)).rows[0];
const bLogCount = await one(`select count(*)::int from public.strain_logs where user_id = '${b}'`);
// Earned = 1 thumbs up received + 1 point per log posted.
if (card.joint_points === 1 && card.given_by_me && tally.received === 1 + bLogCount) console.log("ok  Joint Points count on the log and in the tally (+1 per log posted)");
else fail(`Joint Points wrong: ${JSON.stringify(card)} ${JSON.stringify(tally)}`);
const notes = (await db.query(`select (n).log_id from public.strain_notes((select id from public.strains where name = 'Blue Dream')) n`)).rows;
if (notes.length && notes[0].log_id === bLog) console.log("ok  Strain of the Week notes, most Joint Points first");
else fail(`strain notes wrong: ${JSON.stringify(notes)}`);
const likeYou = (await db.query(`select (card).username, matching_terpenes from public.feed_like_you()`)).rows;
const aHasMyrcene = (await db.query(`select ${myrcene} = any(public.my_terpene_ids()) as y`)).rows[0].y;
if (aHasMyrcene ? likeYou.some((r) => r.username === bName && r.matching_terpenes.includes("Myrcene")) : likeYou.length === 0)
  console.log("ok  Like You shows friends' logs that share your terpenes");
else fail(`Like You wrong: ${JSON.stringify(likeYou)} (a has Myrcene: ${aHasMyrcene})`);
await as(c);
const sugg = (await db.query(`select (card).username from public.feed_suggested(0, 50)`)).rows.map((r) => r.username);
if (sugg.includes(aName) && !sugg.includes(bName) && !sugg.includes(cName)) console.log("ok  Suggested feed shows non-friends only");
else fail(`Suggested feed wrong: ${JSON.stringify(sugg)}`);
await db.exec(`reset role;`);

// Terpene log: journal entries, lab tests and the Log a strain auto-fill.
const logTerps = await one(`select count(*)::int from public.log_tags where kind = 'terpene'`);
const logObs = await one(`select count(*)::int from public.terpene_observations where source = 'log'`);
if (logTerps > 0 && logTerps === logObs) console.log(`ok  terpene log has every terpene from journal entries (${logObs})`);
else fail(`terpene log should match journal terpenes: ${logObs} vs ${logTerps}`);
const lab = readFileSync(path.join(root, "supabase/seed-lab-terpenes.sql"), "utf8");
await db.exec(lab);
const labRows = await one(`select count(*)::int from public.terpene_observations where source = 'lab'`);
await db.exec(lab);
if (labRows > 5000 && labRows === (await one(`select count(*)::int from public.terpene_observations where source = 'lab'`)))
  console.log(`ok  seed-lab-terpenes.sql (ran twice): ${labRows} lab readings`);
else fail(`lab terpenes wrong: ${labRows}`);
const curaleafStrain = await one(`select s.id from public.terpene_observations o join public.strains s on s.id = o.strain_id
  where o.brand = 'Curaleaf' and o.source = 'lab' limit 1`);
const atShop = await one(`select d.name from public.strain_logs l join public.dispensaries d on d.id = l.dispensary_id
  join public.log_tags lt on lt.log_id = l.id and lt.kind = 'terpene' limit 1`);
const shopStrain = await one(`select l.strain_id from public.strain_logs l join public.dispensaries d on d.id = l.dispensary_id
  join public.log_tags lt on lt.log_id = l.id and lt.kind = 'terpene' limit 1`);
await as(a);
const byBrand = (await db.query(`select * from public.suggest_terpenes(${curaleafStrain}, 'curaleaf', null)`)).rows;
const byShop = (await db.query(`select * from public.suggest_terpenes(${curaleafStrain}, null, 'Curaleaf')`)).rows;
const anywhere = (await db.query(`select * from public.suggest_terpenes(${curaleafStrain}, 'No Such Brand', null)`)).rows;
if (byBrand.length && byBrand[0].basis === "this strain from curaleaf" && byBrand[0].lab_tests
    && byShop[0]?.basis === "this strain from Curaleaf" && anywhere[0]?.basis === "this strain")
  console.log("ok  terpene auto-fill: brand, the shop's own brand, then any brand");
else fail(`suggest_terpenes wrong: ${JSON.stringify({ byBrand, byShop, anywhere })}`);
if (atShop) {
  const r = (await db.query(`select basis from public.suggest_terpenes(${shopStrain}, null, '${atShop.replace(/'/g, "''")}')`)).rows;
  if (r[0]?.basis?.startsWith("this strain at ")) console.log("ok  terpene auto-fill uses what was logged at that shop");
  else fail(`suggest_terpenes by shop wrong: ${JSON.stringify(r)}`);
}
if ((await one(`select count(*)::int from public.terpene_observations`)) === 0) console.log("ok  the terpene log can't be read directly (only in totals)");
else fail("the terpene log should not be readable directly");
await db.exec(`reset role;`);

// Demo people.
const demo = readFileSync(path.join(root, "supabase/demo-data.sql"), "utf8");
await db.exec(demo);
await db.exec(demo);
const demoPeople = await one(`select count(*)::int from public.profiles where is_demo`);
const demoLogs = await one(`select count(*)::int from public.strain_logs l join public.profiles p on p.id = l.user_id where p.is_demo`);
const demoTerps = await one(`select count(*)::int from public.profile_picks pp join public.profiles p on p.id = pp.user_id where p.is_demo and pp.kind = 'terpene'`);
const demoObs = await one(`select count(*)::int from public.terpene_observations o join public.strain_logs l on l.id = o.log_id join public.profiles p on p.id = l.user_id where p.is_demo`);
const demoFriends = await one(`select count(*)::int from public.friendships f join public.profiles p on p.id = f.requester_id where p.is_demo`);
if (demoPeople === 3 && demoLogs === 5 && demoTerps > 0 && demoObs > 0 && demoFriends > 0)
  console.log(`ok  demo-data.sql (ran twice): ${demoPeople} people, ${demoLogs} entries, ${demoFriends} friendships`);
else fail(`demo data wrong: ${JSON.stringify({ demoPeople, demoLogs, demoTerps, demoObs, demoFriends })}`);
await as(a);
const atCuraleaf = (await db.query(`select basis from public.suggest_terpenes((select id from public.strains where name = 'Blue Dream'), null, 'Curaleaf')`)).rows;
if (atCuraleaf[0]?.basis === "this strain at Curaleaf") console.log("ok  terpene auto-fill uses what was logged at that shop");
else fail(`suggest_terpenes by shop wrong: ${JSON.stringify(atCuraleaf)}`);
await db.exec(`reset role;`);
await db.exec(readFileSync(path.join(root, "supabase/demo-remove.sql"), "utf8"));
if ((await one(`select count(*)::int from public.profiles where is_demo`)) === 0
    && (await one(`select count(*)::int from public.terpene_observations o where o.log_id is not null and not exists (select 1 from public.strain_logs l where l.id = o.log_id)`)) === 0)
  console.log("ok  demo-remove.sql removes every demo person and entry");
else fail("demo-remove left demo data behind");

// Admins and moderators.
await as(a);
await expectError(`update public.profiles set role = 'admin' where id = '${a}'`, "making yourself an admin");
await db.exec(`reset role;`);
await db.exec(`update public.profiles set role = 'admin' where id = '${a}'`);
const ownLog = await one(`select id from public.strain_logs where user_id = '${a}' limit 1`);
await as(a);
await db.exec(`insert into public.joint_points (giver_id, log_id) values ('${a}', ${ownLog})`);
console.log("ok  admins can give a Joint Point to their own log");
await db.exec(`reset role;`);

// Up to 6 terpenes with optional percentages, and 12 smells.
const sixTerps = (await db.query(`select array_agg(id) as a from (select id from public.terpenes order by id limit 7) t`)).rows[0].a;
await as(a);
const pctLog = await one(`select public.save_strain_log(null, ${blueDream}, null, null, null, null, null, null, 4::smallint, null,
  '{${sixTerps.slice(0, 6).join(",")}}', '{}', '{}', array['a','b','c','d','e','f','g','h','i','j','k','l'], array[0.85, null, 0, 120]::numeric[])`);
await db.exec(`reset role;`);
const pcts = (await db.query(`select percent from public.log_tags where log_id = ${pctLog} and kind = 'terpene' order by id`)).rows.map((r) => r.percent === null ? null : Number(r.percent));
const obsPct = await one(`select count(*)::int from public.terpene_observations where log_id = ${pctLog} and percent = 0.85`);
const smellCount = await one(`select cardinality(smells) from public.strain_logs where id = ${pctLog}`);
if (JSON.stringify(pcts) === "[0.85,null,null,null,null,null]" && obsPct === 1 && smellCount === 12)
  console.log("ok  6 terpenes with optional percentages (bad ones dropped), 12 smells");
else fail(`terpene percentages wrong: ${JSON.stringify({ pcts, obsPct, smellCount })}`);
await as(a);
await expectError(`select public.save_strain_log(null, ${blueDream}, null, null, null, null, null, null, 4::smallint, null, '{${sixTerps.join(",")}}', '{}', '{}')`, "7 terpenes");
await db.exec(`reset role;`);

// Brand names come off strain names: an entry on "Jungle Boys Gelato" moves to Gelato, brand Jungle Boys.
await db.exec(`insert into public.strains (name) values ('Jungle Boys Gelato')`);
await as(a);
const jbLog = await one(`select public.save_strain_log(null, (select id from public.strains where name = 'Jungle Boys Gelato'), null, null, null, null, null, null, 4::smallint, null, '{1}', '{}', '{}')`);
await db.exec(`reset role;`);
await db.exec(readFileSync(path.join(root, "supabase/seed.sql"), "utf8"));
const moved = (await db.query(`select s.name, l.brand from public.strain_logs l join public.strains s on s.id = l.strain_id where l.id = ${jbLog}`)).rows[0];
const gone = await one(`select count(*)::int from public.strains where name = 'Jungle Boys Gelato'`);
if (moved?.name === "Gelato" && moved.brand === "Jungle Boys" && gone === 0) console.log("ok  brand names come off strain names (entries move to the plain strain)");
else fail(`brand split wrong: ${JSON.stringify({ moved, gone })}`);

// Strain search: the well-known strain first.
await as(a);
const wc = (await db.query(`select name from public.search_strains('wedding', 8)`)).rows.map((r) => r.name);
const og = (await db.query(`select name from public.search_strains('og', 3)`)).rows.map((r) => r.name);
await db.exec(`reset role;`);
if (wc[0] === "Wedding Cake" && og.length === 3) console.log(`ok  strain search: ${wc.slice(0, 3).join(", ")} / ${og.join(", ")}`);
else fail(`strain search order wrong: ${JSON.stringify({ wc, og })}`);

// Favorite star: up to 3, removing closes the gap, starred favorites come first on the profile.
await db.exec(`reset role;`);
await db.exec(`delete from public.profile_picks where user_id = '${a}' and kind = 'favorite_strain'`);
const fourStrains = (await db.query(`select id from public.strains order by id limit 4`)).rows.map((r) => r.id);
await as(a);
const results = [];
for (const id of fourStrains) results.push(await one(`select public.toggle_favorite_strain(${id})`));
const removed = await one(`select public.toggle_favorite_strain(${fourStrains[0]})`);
const ids = (await one(`select public.my_favorite_strain_ids()`)).map(Number);
const firstFav = await one(`select strain_id from public.profile_favorite_strains('${a}') order by rank limit 1`);
await db.exec(`reset role;`);
const ranks = (await db.query(`select rank from public.profile_picks where user_id = '${a}' and kind = 'favorite_strain' order by rank`)).rows.map((r) => r.rank);
if (results.join() === "added,added,added,full" && removed === "removed" && ids.join() === [fourStrains[1], fourStrains[2]].join()
    && ranks.join() === "1,2" && Number(firstFav) === Number(fourStrains[1]))
  console.log("ok  favorite star: up to 3, unstarring closes the gap, starred ones first on the profile");
else fail(`favorite star wrong: ${JSON.stringify({ results, removed, ids, ranks, firstFav })}`);

// "Which do you like more?": place between neighbors, tie, and a new heart rating clears the place.
await db.exec(`reset role;`);
const rankStrains = (await db.query(`select id from public.strains order by id limit 3 offset 10`)).rows.map((r) => r.id);
await as(a);
const mk = (s) => one(`select public.save_strain_log(null, ${s}, null, null, null, null, null, null, 3::smallint, null, '{}', '{}', '{}')`);
const r1 = await mk(rankStrains[0]);
const firstScore = await one(`select public.place_log_rank(${r1})`);
const r2 = await mk(rankStrains[1]);
await one(`select public.place_log_rank(${r2}, null, ${r1})`);
const r3 = await mk(rankStrains[2]);
await one(`select public.place_log_rank(${r3}, ${r2}, ${r1})`);
const order = (await db.query(`select id from public.strain_logs where id in (${r1}, ${r2}, ${r3}) order by rank_score desc`)).rows.map((r) => Number(r.id));
await one(`select public.place_log_rank(${r3}, null, null, ${r1})`);
const tied = await one(`select (select rank_score from public.strain_logs where id = ${r3}) = (select rank_score from public.strain_logs where id = ${r1})`);
await one(`select public.save_strain_log(${r3}, ${rankStrains[2]}, null, null, null, null, null, null, 4::smallint, null, '{}', '{}', '{}')`);
const cleared = await one(`select rank_score is null from public.strain_logs where id = ${r3}`);
await db.exec(`reset role;`);
if (firstScore === 0 && order.join() === [r2, r3, r1].map(Number).join() && tied && cleared)
  console.log("ok  which-do-you-like-more ranking: placed between, tied, cleared on new hearts");
else fail(`ranking wrong: ${JSON.stringify({ firstScore, order, tied, cleared })}`);

// Profile creation: everything skippable; first-run flow keeps feelings and
// activities; skipped terpenes come from favorite strains' known terpenes.
await db.exec(`reset role;`);
const labStrain = await one(`select strain_id from public.terpene_observations group by strain_id order by count(*) desc limit 1`);
const expectTop = await one(`select terpene_id from public.terpene_observations where strain_id = ${labStrain}
  group by terpene_id order by sum(1.0 / coalesce(rank, 6)) desc, terpene_id limit 1`);
await as(b);
await db.exec(`select public.save_onboarding('{}', '{}', '{}', '{}', null)`);
const emptyOk = await one(`select count(*)::int from public.profile_picks where user_id = '${b}'`);
await db.exec(`select public.save_onboarding('{}', '{${relax}}', '{${chill}}', '{}', 1)`);
await db.exec(`select public.save_onboarding('{}', '{}', '{}', '{${labStrain}}', 2, null, true)`);
const kept = (await db.query(`select kind, source, terpene_id, rank from public.profile_picks where user_id = '${b}' order by kind, rank`)).rows;
await db.exec(`reset role;`);
// "Change your picks" allows 6 activities (this used to break the table's check).
await as(b);
const sixActs = (await db.query(`select id from public.activities order by id limit 6`)).rows.map((r) => r.id).join(",");
await db.exec(`select public.save_onboarding('{}', '{${relax}}', '{${sixActs}}', '{}', 1)`);
const actCount = await one(`select count(*)::int from public.profile_picks where user_id = '${b}' and kind = 'activity'`);
await db.exec(`reset role;`);
if (actCount === 6) console.log("ok  6 activities save from Change your picks");
else fail(`expected 6 activities, got ${actCount}`);
// Consumption methods: each person's own, known values only.
await as(b);
await db.exec(`insert into public.user_preferences (user_id, consumption_methods) values ('${b}', '{roll,vape}')
  on conflict (user_id) do update set consumption_methods = excluded.consumption_methods`);
await expectError(`update public.user_preferences set consumption_methods = '{rocket}'`, "unknown consumption method");
await expectError(`insert into public.user_preferences (user_id) values ('${a}')`, "saving someone else's consumption methods");
await as(a);
const peeked = await one(`select count(*)::int from public.user_preferences`);
await db.exec(`reset role; set role anon`);
await expectError(`select * from public.user_preferences`, "visitor reading consumption methods");
await db.exec(`reset role;`);
if (peeked === 0) console.log("ok  consumption methods are private to each person");
else fail("another member can see consumption methods");
// Profile setup: a person's own half-finished answers, and known "Unsure Yet" questions only.
await as(b);
await db.exec(`update public.user_preferences set setup_draft = '{"version":1,"step":"topics"}', unsure = '{strains,avatar}'`);
await expectError(`update public.user_preferences set unsure = '{rocket}'`, "unknown Unsure Yet question");
await expectError(`update public.user_preferences set setup_draft = to_jsonb(repeat('x', 9000))`, "oversized profile setup draft");
const draftStep = await one(`select setup_draft->>'step' from public.user_preferences`);
await as(a);
const othersDraft = await one(`select count(*)::int from public.user_preferences where user_id = '${b}'`);
await db.exec(`reset role;`);
if (draftStep === "topics" && othersDraft === 0) console.log("ok  profile setup remembers where each person left off, privately");
else fail(`profile setup draft wrong: ${JSON.stringify({ draftStep, othersDraft })}`);
const fromStrains = kept.filter((r) => r.kind === "terpene");
if (emptyOk === 0 && kept.some((r) => r.kind === "effect") && kept.some((r) => r.kind === "activity")
    && fromStrains.length > 0 && fromStrains.every((r) => r.source === "from_logs") && Number(fromStrains[0].terpene_id) === Number(expectTop))
  console.log(`ok  profile creation: all skippable, keeps feelings/activities, ${fromStrains.length} terpenes from favorite strains`);
else fail(`profile creation wrong: ${JSON.stringify({ emptyOk, kept, expectTop })}`);

// Brand guess: a strain with lab results suggests its makers; a shop's own logs rank first.
await db.exec(`reset role;`);
const brandStrain = await one(`select strain_id from public.terpene_observations where brand is not null group by strain_id order by count(distinct brand) desc limit 1`);
const shopRow = (await db.query(`select id, name from public.dispensaries order by id limit 1`)).rows[0];
await db.exec(`insert into public.terpene_observations (strain_id, brand, dispensary_id, terpene_id, source, source_note)
  values (${brandStrain}, 'Zz Test Brand', ${shopRow.id}, 1, 'team', 'check')`);
await as(a);
const guesses = (await db.query(`select brand, basis from public.suggest_brands(${brandStrain}, '${shopRow.name.replace(/'/g, "''")}')`)).rows;
const brandAnywhere = (await db.query(`select brand, basis from public.suggest_brands(${brandStrain})`)).rows;
await db.exec(`reset role; delete from public.terpene_observations where source_note = 'check';`);
if (guesses[0]?.brand === "Zz Test Brand" && guesses[0].basis === "logged here before" && brandAnywhere.length > 0 && brandAnywhere.every((g) => g.basis === "makes this strain"))
  console.log(`ok  brand guess: ${guesses.map((g) => `${g.brand} (${g.basis})`).join(", ")}`);
else fail(`brand guess wrong: ${JSON.stringify({ guesses, brandAnywhere })}`);

// Terpene Library: every terpene has facts; "for you" stats come from your own logs.
await as(b);
const lib = (await db.query(`select * from public.terpene_library()`)).rows;
const high = (await db.query(`select name, share from public.strains_high_in('Myrcene', 5)`)).rows;
await db.exec(`reset role;`);
const missing = lib.filter((t) => !t.about || t.found_in.length === 0).map((t) => t.name);
const lin = lib.find((t) => t.name === "Linalool");
if (lib.length >= 25 && missing.length === 0 && lin.my_logs >= 2 && lin.known_for.length > 0 && high.length > 0 && high.every((h) => Number(h.share) >= 0.5))
  console.log(`ok  terpene library: ${lib.length} terpenes with facts; Linalool in ${lin.my_logs} of your logs; high in Myrcene: ${high.map((h) => h.name).join(", ")}`);
else fail(`terpene library wrong: ${JSON.stringify({ n: lib.length, missing, lin, high })}`);

// Points Place: spend earned Joint Points on a premium avatar; can't use it before buying.
await db.exec(`reset role;`);
const ppRoyal = (await db.query(`select si.id, si.price, si.avatar_id from public.shop_items si where si.name = 'Royal cloud'`)).rows[0];
const ppTeaser = await one(`select id from public.shop_items where available = false limit 1`);
await as(a);
const ppBefore = (await db.query(`select * from public.my_points()`)).rows[0];
const ppBlocked = await db.query(`update public.profiles set avatar_id = ${ppRoyal.avatar_id} where id = '${a}'`).then(() => false, () => true);
const ppShort = await one(`select public.buy_shop_item(${ppRoyal.id}::smallint)`);
const ppSoon = await one(`select public.buy_shop_item(${ppTeaser}::smallint)`);
await db.exec(`reset role;`);
// Give person a enough Joint Points from fresh fake givers.
const ppLog = await one(`select id from public.strain_logs where user_id = '${a}' limit 1`);
for (let i = 0; i < ppRoyal.price; i++) {
  const g = `00000000-0000-0000-0001-${String(i).padStart(12, "0")}`;
  await db.exec(signUp(g, `jp_giver_${i}`, "1990-01-01"));
  await db.exec(`insert into public.joint_points (giver_id, log_id) values ('${g}', ${ppLog})`);
}
await as(a);
const ppBought = await one(`select public.buy_shop_item(${ppRoyal.id}::smallint)`);
const boughtAgain = await one(`select public.buy_shop_item(${ppRoyal.id}::smallint)`);
await db.exec(`update public.profiles set avatar_id = ${ppRoyal.avatar_id} where id = '${a}'`);
const ptsAfter = (await db.query(`select * from public.my_points()`)).rows[0];
await db.exec(`reset role;`);
if (ppBlocked && ppShort === "short" && ppSoon === "unavailable" && ppBought === "bought" && boughtAgain === "owned" && ptsAfter.spent === ppRoyal.price && ptsAfter.balance === ptsAfter.earned - ppRoyal.price)
  console.log(`ok  Points Place: locked until bought, ${ppRoyal.price} points spent, teasers can't be bought (balance ${ppBefore.balance} -> ${ptsAfter.balance})`);
else fail(`Points Place wrong: ${JSON.stringify({ ppBlocked, ppShort, ppSoon, ppBought, boughtAgain, ppBefore, ptsAfter })}`);

// Package scan: the lab report link and lab terpenes are saved on your own entry only.
const scanLog = await one(`select id from public.strain_logs where user_id = '${a}' limit 1`);
const scanMyrcene = await one(`select id from public.terpenes where name = 'Myrcene'`);
await as(b);
const scanOthers = await db.query(`select public.record_package_scan(${scanLog}, 'https://lab.example/coa.pdf')`).then(() => false, () => true);
await as(a);
await db.exec(`select public.record_package_scan(${scanLog}, 'https://lab.example/coa.pdf', '2026-10-03', 'JH-2207',
  '[{"terpene_id": ${scanMyrcene}, "percent": 0.612}]'::jsonb)`);
await db.exec(`select public.record_package_scan(${scanLog}, 'https://lab.example/coa.pdf', '2026-10-03', 'JH-2207',
  '[{"terpene_id": ${scanMyrcene}, "percent": 0.612}]'::jsonb)`);
const scanBadLink = await db.query(`select public.record_package_scan(${scanLog}, 'javascript:alert(1)')`).then(() => false, () => true);
await db.exec(`reset role;`);
const scanRow = (await db.query(`select coa_url, lab_tested_on::text as tested, lab_batch from public.strain_logs where id = ${scanLog}`)).rows[0];
const scanObs = (await db.query(`select count(*)::int as n, max(percent)::float as p from public.terpene_observations where log_id = ${scanLog} and source = 'scan'`)).rows[0];
if (scanOthers && scanBadLink && scanRow.coa_url === "https://lab.example/coa.pdf" && scanRow.tested === "2026-10-03" && scanRow.lab_batch === "JH-2207" && scanObs.n === 1 && scanObs.p === 0.612)
  console.log("ok  package scan: lab link, test date, batch and lab terpenes saved once, only by the owner");
else fail(`package scan wrong: ${JSON.stringify({ scanOthers, scanBadLink, scanRow, scanObs })}`);

// Sign in with Google: no profile until /welcome; 21+ still enforced; under-21 accounts removed.
const gOld = "00000000-0000-0000-0002-000000000001";
const gYoung = "00000000-0000-0000-0002-000000000002";
await db.exec(`insert into auth.users (id, raw_user_meta_data) values ('${gOld}', '{"full_name": "Goo Gle"}'), ('${gYoung}', '{"full_name": "Young One"}')`);
const gNoProfile = await one(`select count(*)::int from public.profiles where id in ('${gOld}', '${gYoung}')`);
await as(gOld);
const gTaken = await one(`select public.finish_sign_up('Goo Gle', 'SESH_JT', '1990-05-05')`);
const gOk = await one(`select public.finish_sign_up('Goo Gle', 'goo.gle', '1990-05-05')`);
const gAgain = await one(`select public.finish_sign_up('Goo Gle', 'goo.gle2', '1990-05-05')`);
await as(gYoung);
const gUnder = await one(`select public.finish_sign_up('Young One', 'young.one', (current_date - interval '20 years')::date)`);
await db.exec(`select public.delete_unfinished_account()`);
await as(gOld);
await db.exec(`select public.delete_unfinished_account()`);
await db.exec(`reset role;`);
const gLeft = (await db.query(`select id from auth.users where id in ('${gOld}', '${gYoung}')`)).rows.map((r) => r.id);
if (gNoProfile === 0 && gTaken === "taken" && gOk === "ok" && gAgain === "exists" && gUnder === "under_21" && gLeft.length === 1 && gLeft[0] === gOld)
  console.log("ok  Google sign-up: finished on /welcome, username checked, under-21 refused and removed, finished accounts kept");
else fail(`Google sign-up wrong: ${JSON.stringify({ gNoProfile, gTaken, gOk, gAgain, gUnder, gLeft })}`);

// Visitors (signed out) can browse the Feed and the Terpene Library, but not read journals directly.
await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); set role anon;`);
const vFeed = await one(`select count(*)::int from public.feed_suggested(0, 50)`);
const vWeek = await db.query(`select * from public.strain_of_the_week()`).then(() => true, () => false);
const vLib = await one(`select count(*)::int from public.terpene_library()`);
const vDirect = await db.query(`select count(*)::int as n from public.strain_logs`).then((r) => (r.rows[0].n > 0 ? "readable" : "blocked"), () => "blocked");
const vLikeYou = await db.query(`select * from public.feed_like_you(5)`).then(() => "readable", () => "blocked");
await db.exec(`reset role;`);
const recentLogs = await one(`select count(*)::int from public.strain_logs where logged_on >= current_date - 13`);
if (vFeed > 0 && vFeed === Math.min(50, recentLogs) && vWeek && vLib === 25 && vDirect === "blocked" && vLikeYou === "blocked")
  console.log(`ok  visitors: feed shows ${vFeed} recent logs, Terpene Library open, journals and Like You stay private`);
else fail(`visitor browsing wrong: ${JSON.stringify({ vFeed, recentLogs, vWeek, vLib, vDirect, vLikeYou })}`);

// @-mentions: only friends are recorded, edits update the list, and the friend sees it.
await db.exec(`reset role;
  delete from public.friendships where '${a}' in (requester_id, addressee_id) or '${c}' in (requester_id, addressee_id);
  insert into public.friendships (requester_id, addressee_id, status, accepted_at) values ('${a}', '${b}', 'accepted', now());`);
const mName = (id) => one(`select username from public.profiles where id = '${id}'`);
const [mB, mC] = [await mName(b), await mName(c)];
await as(a);
const mLog = await one(`select id from public.strain_logs where user_id = '${a}' limit 1`);
await db.exec(`update public.strain_logs set notes = 'Great with @${mB.toUpperCase()} and @${mC}.' where id = ${mLog}`);
const mFirst = (await db.query(`select user_id from public.log_mentions where log_id = ${mLog}`)).rows.map((r) => r.user_id);
const mHandles = (await db.query(`select username from public.my_friend_handles()`)).rows.map((r) => r.username);
await as(b);
const mSeen = (await db.query(`select log_id from public.my_mentions(5)`)).rows.map((r) => Number(r.log_id));
await as(a);
await db.exec(`update public.strain_logs set notes = 'Solo sesh.' where id = ${mLog}`);
const mAfter = await one(`select count(*)::int from public.log_mentions where log_id = ${mLog}`);
await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); set role anon;`);
const mAnon = await db.query(`select * from public.my_mentions(5)`).then(() => "readable", () => "blocked");
await db.exec(`reset role;`);
if (mFirst.length === 1 && mFirst[0] === b && mHandles.includes(mB) && !mHandles.includes(mC) && mSeen.includes(mLog) && mAfter === 0 && mAnon === "blocked")
  console.log("ok  @-mentions: friends only, case-insensitive, cleared on edit, shown to the friend");
else fail(`@-mentions wrong: ${JSON.stringify({ mFirst, mHandles, mSeen, mAfter, mAnon })}`);

// Ads: only running ads are visible, sizes are limited, and views/clicks are counted.
await db.exec(`reset role;
  insert into public.ads (advertiser, image_url, link_url, alt_text, width, height) values
    ('Glass Co', 'https://cdn.example/a.png', 'https://glass.example', 'Glass Co pipes', 300, 250);
  insert into public.ads (advertiser, image_url, link_url, alt_text, width, height, active) values
    ('Off Co', 'https://cdn.example/b.png', 'https://off.example', 'Off Co ad', 160, 600, false);`);
await expectError(`insert into public.ads (advertiser, image_url, link_url, alt_text, width, height) values ('Big', 'https://x.example/a.png', 'https://x.example', 'Too big', 728, 90)`, "ad size not in the slot");
await expectError(`insert into public.ads (advertiser, image_url, link_url, alt_text, width, height) values ('Bad', 'http://x.example/a.png', 'javascript:alert(1)', 'Bad link', 300, 250)`, "ad link not https");
await db.exec(`select set_config('request.jwt.claim.sub', '', false); set role anon;`);
const adSeen = (await db.query(`select advertiser from public.ads`)).rows.map((r) => r.advertiser);
const adId = await one(`select id from public.ads where advertiser = 'Glass Co'`);
await db.exec(`select public.count_ad(${adId}, 'view'); select public.count_ad(${adId}, 'view'); select public.count_ad(${adId}, 'click'); select public.count_ad(${adId}, 'nope');`);
const adStatsHidden = await db.query(`select * from public.ad_stats`).then((r) => (r.rows.length ? "readable" : "blocked"), () => "blocked");
const adWrite = await db.query(`insert into public.ads (advertiser, image_url, link_url, alt_text, width, height) values ('Sneaky', 'https://x.example/a.png', 'https://x.example', 'Sneaky ad', 300, 250)`).then(() => "allowed", () => "blocked");
await db.exec(`reset role;`);
const adStats = (await db.query(`select views, clicks from public.ad_stats where ad_id = ${adId}`)).rows[0];
if (adSeen.length === 1 && adSeen[0] === "Glass Co" && adStats?.views === 2 && adStats?.clicks === 1 && adStatsHidden === "blocked" && adWrite === "blocked")
  console.log("ok  ads: only running ads shown, IAB sizes and https only, views and clicks counted, stats private");
else fail(`ads wrong: ${JSON.stringify({ adSeen, adStats, adStatsHidden, adWrite })}`);

// Free-typed strain names: normal names (even ones that look like words) save; slurs and hate speech don't.
await as(a);
const okNames = ["Gal Pal", "Cracker Jack", "Grape Ape", "Pakistan Chitral Kush", "Raccoon Kush", "Scunthorpe Haze"];
const okIds = [];
for (const n of okNames) okIds.push(await one(`select public.add_strain('${n}')`));
const badNames = ["N1gg3r Kush", "f.a.g.g.o.t", "White Power OG", "kike haze"];
const badRefused = [];
for (const n of badNames) badRefused.push(await db.query(`select public.add_strain('${n}')`).then(() => false, () => true));
const galAgain = await one(`select public.add_strain('gal   pal')`);
if (okIds.every(Boolean) && badRefused.every(Boolean) && String(galAgain) === String(okIds[0]))
  console.log("ok  free-typed strains: normal names added, slurs and hate speech refused, repeats reuse the same strain");
else fail(`free-typed strains wrong: ${JSON.stringify({ okIds, badRefused, galAgain })}`);
await db.exec(`reset role;`);

// Posting a log earns 1 Joint Point; deleting it takes the point back.
await as(b);
const pBefore = (await db.query(`select * from public.my_points()`)).rows[0];
const pStrain = await one(`select id from public.strains order by id limit 1`);
const pLog = await one(`select public.save_strain_log(null, ${pStrain}, current_date, null, null, null, null, null, null::smallint, null, '{}', '{}', '{}')`);
const pAfter = (await db.query(`select * from public.my_points()`)).rows[0];
await db.exec(`delete from public.strain_logs where id = ${pLog}`);
const pDeleted = (await db.query(`select * from public.my_points()`)).rows[0];
await db.exec(`reset role;`);
if (pAfter.earned === pBefore.earned + 1 && pAfter.balance === pBefore.balance + 1 && pDeleted.earned === pBefore.earned)
  console.log(`ok  posting a log earns 1 Joint Point (${pBefore.earned} -> ${pAfter.earned}), deleting it takes it back`);
else fail(`points for posting wrong: ${JSON.stringify({ pBefore, pAfter, pDeleted })}`);

// Loose dates: "summer '97" is kept for showing, and only on your own entries.
await as(b);
const looseLog = await one(`select id from public.strain_logs where user_id = '${b}' order by id limit 1`);
await db.exec(`update public.strain_logs set logged_when = 'summer ''97', logged_on = '1997-07-01' where id = ${looseLog}`);
const looseCard = (await db.query(`select logged_when from public.log_cards where log_id = ${looseLog}`)).rows[0];
await expectError(`update public.strain_logs set logged_when = '${"x".repeat(31)}' where id = ${looseLog}`, "loose date over 30 characters");
await as(a);
await db.exec(`update public.strain_logs set logged_when = 'hacked' where id = ${looseLog}`);
await db.exec(`reset role;`);
const looseAfter = await one(`select logged_when from public.strain_logs where id = ${looseLog}`);
if (looseCard?.logged_when === "summer '97" && looseAfter === "summer '97") console.log("ok  loose dates: summer '97 saved and shown, max 30 characters, others can't change it");
else fail(`loose dates wrong: ${JSON.stringify({ looseCard, looseAfter })}`);

// Sesh Rooms: private rooms for the host's circle, comments, 👍 floating, bans and strikes, time, clips.
{
  const u = (n) => `00000000-0000-0000-0000-0000000001${String(n).padStart(2, "0")}`;
  const names = ["host_hal", "pal_pam", "fof_finn", "stranger_sam", "host_two", "host_three", "host_four"];
  for (let i = 0; i < names.length; i++) await db.exec(signUp(u(i), names[i], "1990-02-02"));
  const [hal, pam, finn, sam, h2, h3, h4] = names.map((_, i) => u(i));
  const befriend = (x, y) => db.exec(`insert into public.friendships (requester_id, addressee_id, status) values ('${x}', '${y}', 'accepted')`);
  await befriend(hal, pam); await befriend(pam, finn);
  for (const h of [h2, h3, h4]) await befriend(h, sam);
  const topic = await one(`select id from public.room_topics where name = 'Stoned Philosophy'`);
  const res = {};
  await expectError(`set role authenticated; select set_config('request.jwt.claim.sub', '${hal}', false); select public.start_sesh_room('Selling 8ths $30 hmu', ${topic}::smallint, '{}')`, "Sesh Room title with sale talk");
  await db.exec(`reset role;`);
  await as(hal);
  res.circle = (await db.query(`select username from public.my_room_circle()`)).rows.map((r) => r.username).join(",");
  const room = await one(`select public.start_sesh_room('Late night thoughts', ${topic}::smallint, '{}')`);
  res.invitePam = await one(`select public.invite_to_room('${room}', '${pam}')`);
  res.inviteFinn = await one(`select public.invite_to_room('${room}', '${finn}')`);
  res.inviteSam = await one(`select public.invite_to_room('${room}', '${sam}')`);
  res.options = (await db.query(`select username, relation from public.room_invite_options('${room}')`)).rows.map((r) => r.username).join(",");
  await db.exec(`select public.room_heartbeat('${room}', 3, 2)`);
  await db.exec(`select public.room_heartbeat('${room}', 3, 2)`); // a second check-in right away doesn't count twice
  await db.exec(`reset role;`);
  res.usageCounted = Number(await one(`select person_minutes from public.video_usage`)) === 2.5;
  await as(hal);
  await as(sam);
  res.samCheck = await one(`select public.room_join_check('${room}')`);
  res.samSees = (await db.query(`select * from public.sesh_rooms where id = '${room}'`)).rows.length;
  await as(pam);
  res.pamCheck = await one(`select public.room_join_check('${room}')`);
  await as(hal);
  await db.exec(`select public.lock_sesh_room('${room}', true)`);
  await as(pam);
  res.pamLocked = await one(`select public.room_join_check('${room}')`);
  await as(hal);
  await db.exec(`select public.lock_sesh_room('${room}', false)`);
  await as(pam);
  res.pamHome = (await db.query(`select title from public.live_sesh_rooms()`)).rows.map((r) => r.title).join(",");
  res.pamNotice = (await db.query(`select title, link_href from public.user_notices where kind = 'room_invite'`)).rows.map((r) => `${r.title}|${r.link_href}`).join(",");
  res.pamFriendsLive = (await db.query(`select title, invited from public.friends_live_rooms()`)).rows.map((r) => `${r.title}|${r.invited}`).join(",");
  const c1 = await one(`select public.post_room_comment('${room}', 'Is a hot dog a sandwich?')`);
  res.saleRefused = await db.query(`select public.post_room_comment('${room}', 'my plug has zips, venmo me')`).then(() => false, () => true);
  await as(finn);
  await db.exec(`select public.toggle_comment_like(${c1})`);
  await as(hal);
  await db.exec(`select public.toggle_comment_like(${c1})`);
  res.floatAt2 = await one(`select floated_at is not null from public.room_comments where id = ${c1}`);
  await db.exec(`select public.pin_room_comment(${c1}, 'forever')`);
  // Ban Finn: kicked, kept out of Hal's rooms, strike 1 with a notice.
  res.strike = await one(`select public.ban_from_rooms('${room}', '${finn}', 'jerk')`);
  await as(finn);
  res.finnCheck = await one(`select public.room_join_check('${room}')`);
  res.finnNotice = (await db.query(`select body from public.user_notices where kind <> 'room_invite'`)).rows[0]?.body ?? "";
  // Points: not enough to extend.
  await as(pam);
  res.extend = await one(`select public.extend_sesh_room('${room}')`);
  // Clips go to the host as pending.
  const clip = await one(`select public.submit_room_clip('${room}', '${pam}/clip1.webm', 4, 19)`);
  await as(sam);
  res.samSeesClip = (await db.query(`select 1 from public.room_clips`)).rows.length;
  await as(pam);
  res.pamCantPost = await db.query(`select public.review_room_clip('${clip}', 'post')`).then(() => false, () => true);
  await as(hal);
  await db.exec(`select public.review_room_clip('${clip}', 'post')`);
  await db.exec(`select public.end_sesh_room('${room}')`);
  res.pinsAfterEnd = await one(`select count(*)::int from public.room_pins`);
  await as(sam);
  res.samSeesPosted = (await db.query(`select 1 from public.room_clips where status = 'posted'`)).rows.length;
  res.samCantDelete = await db.query(`select public.delete_room_clip('${clip}')`).then(() => false, () => true);
  await as(pam);
  res.pamDeletes = await one(`select public.delete_room_clip('${clip}')`);
  // Three different hosts ban Sam: locked out of every room for 3 days.
  for (const h of [h2, h3, h4]) {
    await as(h);
    const r = await one(`select public.start_sesh_room('Room of ${h.slice(-2)}', ${topic}::smallint, '{${sam}}')`);
    res.lastStrike = await one(`select public.ban_from_rooms('${r}', '${sam}', 'other', 'kept spamming links')`);
  }
  await as(sam);
  res.samLocked = await one(`select public.room_locked_out()`);
  await db.exec(`reset role; update public.video_usage set person_minutes = 4900`);
  await as(hal);
  res.budget = await one(`select state from public.video_budget()`);
  res.pausedStart = await db.query(`select public.start_sesh_room('One more', ${topic}::smallint, '{}')`).then(() => false, () => true);
  await db.exec(`reset role; update public.video_usage set person_minutes = 0`);
  await as(sam);
  res.samCantStart = await db.query(`select public.start_sesh_room('My room', ${topic}::smallint, '{}')`).then(() => false, () => true);
  await db.exec(`reset role;`);
  const ok = res.pamNotice === `host_hal invite: Let's Sesh|/rooms/${room}` && res.pamFriendsLive === "Late night thoughts|true" && res.invitePam === "invited" && res.inviteFinn === "invited" && res.inviteSam === "not_in_circle"
     && res.options === "pal_pam,fof_finn" && res.circle === "pal_pam,fof_finn" && res.samCheck === "not_invited" && res.samSees === 0
    && res.pamCheck === "guest" && res.pamLocked === "guest_locked" && res.pamHome === "Late night thoughts" && res.saleRefused
    && res.floatAt2 === true && res.strike === 1 && res.finnCheck === "banned" && res.finnNotice.includes("strike 1 of 3")
    && res.extend === "short" && res.samSeesClip === 0 && res.pamCantPost && res.pinsAfterEnd === 1
    && res.samSeesPosted === 1 && res.samCantDelete && res.pamDeletes === `${pam}/clip1.webm` && res.lastStrike === 3 && res.samLocked === true && res.samCantStart && res.budget === "paused" && res.pausedStart && res.usageCounted;
  if (ok) console.log("ok  Sesh Rooms: circle-only invites, sale talk refused, pins, bans + 3 strikes, time costs points, clips need the host's OK");
  else fail(`Sesh Rooms wrong: ${JSON.stringify(res)}`);
}

// Sesh Rooms ducks: 5 per sesh (5, 10, 15, 25, 35 min = 5, 5, 12, 15, 15 points), need 2+ people,
// 15 a day. Extra time: 20 points = 25 minutes, 12 points back.
{
  const u = (n) => `00000000-0000-0000-0000-0000000001${String(n).padStart(2, "0")}`;
  const [hal, pam, , sam] = [0, 1, 2, 3].map(u);
  const topic = await one(`select id from public.room_topics where name = 'Stoned Philosophy'`);
  const res = {};
  const newRoom = async (title) => {
    await as(hal);
    const r = await one(`select public.start_sesh_room('${title}', ${topic}::smallint, '{}')`);
    await db.exec(`select public.invite_to_room('${r}', '${pam}')`);
    return r;
  };
  const setup = (r, mins, people) => db.exec(`reset role; update public.sesh_rooms set started_at = now() - interval '${mins} minutes', on_camera = ${people}, watching = 0 where id = '${r}'`);
  const catchAll = async (r) => {
    await as(pam);
    const out = [];
    for (let d = 1; d <= 5; d++) out.push(await one(`select public.catch_room_duck('${r}', ${d}::smallint)`));
    return out.join(",");
  };
  const a = await newRoom("Duck one");
  await setup(a, 36, 1);
  await as(pam);
  res.alone = await one(`select public.catch_room_duck('${a}', 1::smallint)`);
  res.welcomeAlone = await one(`select public.catch_room_duck('${a}', 0::smallint)`); // welcome duck pays solo
  await setup(a, 36, 2);
  await as(pam);
  const before = Number(await one(`select balance from public.my_points()`));
  res.all = await catchAll(a);
  res.again = await one(`select public.catch_room_duck('${a}', 1::smallint)`);
  res.plus52 = Number(await one(`select balance from public.my_points()`)) - before;
  res.mine = (await one(`select public.my_room_ducks('${a}')`)).join(",");
  const endsBefore = await one(`select extract(epoch from ends_at) from public.sesh_rooms where id = '${a}'`);
  res.extend = await one(`select public.extend_sesh_room('${a}')`);
  res.net = Number(await one(`select balance from public.my_points()`)) - before - 52;
  res.mins = Math.round((Number(await one(`select extract(epoch from ends_at) from public.sesh_rooms where id = '${a}'`)) - Number(endsBefore)) / 60);
  await as(sam);
  res.samRefused = await db.query(`select public.catch_room_duck('${a}', 1::smallint)`).then(() => false, () => true);
  // 2 people in the room: one 👍 from the other person floats a comment.
  await as(pam);
  const cm = await one(`select public.post_room_comment('${a}', 'quack quack')`);
  await as(hal);
  await db.exec(`select public.toggle_comment_like(${cm})`);
  res.smallFloat = await one(`select floated_at is not null from public.room_comments where id = ${cm}`);
  const b = await newRoom("Duck two");
  await setup(b, 1, 1);
  await as(pam);
  res.welcomeTwice = await one(`select public.catch_room_duck('${b}', 0::smallint)`); // once a day
  await setup(b, 6, 2);
  await as(pam);
  res.tooSoon = await one(`select public.catch_room_duck('${b}', 3::smallint)`);
  await setup(b, 36, 2);
  res.b = await catchAll(b);
  const c = await newRoom("Duck three");
  await setup(c, 36, 2);
  res.c = await catchAll(c);
  const d = await newRoom("Duck four");
  await setup(d, 36, 2);
  res.d = await catchAll(d);
  await db.exec(`reset role;`);
  const ok = res.alone === "alone" && res.welcomeAlone === "caught" && res.welcomeTwice === "welcome_used" && res.all === "caught,caught,caught,caught,caught" && res.again === "already"
    && res.plus52 === 52 && res.mine === "0,1,2,3,4,5" && res.extend === "extended" && res.net === -8 && res.mins === 25
    && res.samRefused && res.smallFloat === true && res.tooSoon === "too_soon" && res.b === "caught,caught,caught,caught,caught"
    && res.c === "caught,caught,caught,caught,daily_limit" && res.d === "daily_limit,daily_limit,daily_limit,daily_limit,daily_limit";
  if (ok) console.log("ok  Sesh Rooms ducks: welcome duck pays solo once a day, the rest need 2+ people, 15 a day; 20 points = 25 min + 12 back");
  else fail(`Sesh Rooms ducks wrong: ${JSON.stringify(res)}`);
}

// "How High Are You?": set, share or keep private, clear, 24-hour expiry, shown on feed cards.
await as(b);
await db.exec(`select public.set_my_high(3::smallint)`);
const hhMine = await one(`select public.high_level_of('${b}')`);
await as(a);
const hhPrivate = await one(`select public.high_level_of('${b}')`);
await as(b);
await db.exec(`select public.set_my_high(3::smallint, true)`);
await as(a);
const hh1 = await one(`select public.high_level_of('${b}')`);
const hhCard = await one(`select high_level from public.log_cards where user_id = '${b}' limit 1`);
const hhNames = await one(`select count(*)::int from public.high_levels_for(array[(select username from public.profiles where id = '${b}')])`);
await as(b);
const hhShared = await one(`select shared from public.my_high()`);
await expectError(`select public.set_my_high(5::smallint)`, "how high level 5");
await db.exec(`select public.set_my_high(null)`);
const hh2 = await one(`select public.high_level_of('${b}')`);
await db.exec(`select public.set_my_high(2::smallint, true)`);
await db.exec(`reset role;`);
await db.exec(`update public.high_levels set set_at = now() - interval '25 hours' where user_id = '${b}'`);
await as(a);
const hh3 = await one(`select public.high_level_of('${b}')`);
await db.exec(`reset role;`);
const hhRes = { hhMine, hhPrivate, hh1, hhCard, hhNames, hhShared, hh2, hh3 };
if (hhMine === 3 && hhPrivate === null && hh1 === 3 && hhCard === 3 && hhNames === 1 && hhShared === true && hh2 === null && hh3 === null)
  console.log("ok  how high: private until shared, shown on cards and by username, clears on tap, expires after 24 hours");
else fail(`how high wrong: ${JSON.stringify(hhRes)}`);
// Posts: a topic is required, Brands and Dispo's can name one, votes switch, 3 reports hide a post.
{
  const u = (n) => `00000000-0000-0000-0000-0000000001${String(n).padStart(2, "0")}`;
  const [hal, pam, third, sam] = [0, 1, 2, 3].map(u);
  const topic = async (slug) => one(`select id from public.post_topics where slug = '${slug}'`);
  const refused = (sql) => db.query(sql).then(() => false, (e) => e.message);
  const res = {};
  await db.exec("reset role");
  // The file can be run twice.
  // Dougy's points added a column to posts_page, so the first version can only go back in once that one is out.
  await db.exec("drop function public.posts_page(text, text, text, bigint, text, text, integer, integer)");
  await db.exec(readFileSync(path.join(root, "supabase/migrations/20261227000040_posts.sql"), "utf8"));
  for (const f of ["20261230000180_dougy_points", "20261230000190_dougy_likes_more", "20270102000320_quiet_buddy_points"]) await db.exec(readFileSync(path.join(root, `supabase/migrations/${f}.sql`), "utf8"));
  const [brands, dispos, movies] = [await topic("brands"), await topic("dispos"), await topic("movies")];
  await as(hal);
  res.noTopic = await refused(`select public.create_post(null, 'No topic here', 'hello')`);
  res.empty = await refused(`select public.create_post(${movies}::smallint, 'Nothing in it')`);
  res.sale = await refused(`select public.create_post(${movies}::smallint, 'Got zips', 'venmo me')`);
  res.otherFolder = await refused(`select public.create_post(${movies}::smallint, 'Not mine', null, null, null, 'photo', '${pam}/x.jpg')`);
  const p1 = await one(`select public.create_post(${dispos}::smallint, 'Nice shop', 'Eighths were $35 and the staff knew their terps', 'Buzzy', 'Ithaca, NY')`);
  const p2 = await one(`select public.create_post(${brands}::smallint, 'Great carts', 'Loved these', 'Fernway')`);
  const p3 = await one(`select public.create_post(${movies}::smallint, 'Movie night', null, 'studio ghibli', null, 'photo', '${hal}/abc-1.jpg')`);
  res.ownVote = await refused(`select public.vote_post(${p1}, 1::smallint)`);
  await as(pam);
  await db.exec(`select public.vote_post(${p1}, 1::smallint); select public.vote_post(${p1}, (-1)::smallint); select public.vote_post(${p2}, 1::smallint)`);
  await db.exec(`select public.add_post_comment(${p2}, 'Same here')`);
  res.slur = await refused(`select public.add_post_comment(${p2}, 'text me for a deal')`);
  await db.exec("reset role");
  res.words = [];
  for (const [text, bad] of [["Let's pick a strain, these pics are each in kind", false], ["n1gg3r", true], ["n i g g e r s", true], ["White Power", true], ["you faggots", true], ["I'm a gram and a half in", false]]) {
    if ((await one(`select public.text_has_slur('${text.replaceAll("'", "''")}')`)) !== bad) res.words.push(text);
  }
  res.roomsFalsePositive = await one(`select public.name_is_blocked('Let''s pick a strain')`);
  await as(pam);
  res.notYours = await refused(`select public.delete_post(${p1})`);
  res.direct = await refused(`select * from public.posts`);
  const row = (await db.query(`select * from public.posts_page('dispos')`)).rows[0];
  res.dispo = `${row.about}|${row.about_place}|${row.likes}|${row.my_vote}|${row.mine}`;
  res.popular = Number((await db.query(`select id from public.posts_page(null, null, 'popular')`)).rows[0].id) === Number(p2);
  await db.exec(`reset role; set role anon; select set_config('request.jwt.claim.sub', '', false);`);
  res.visitor = (await db.query(`select * from public.posts_page()`)).rows.length;
  res.visitorComments = (await db.query(`select * from public.post_comment_list(${p2})`)).rows.length;
  res.visitorPost = await refused(`select public.create_post(${movies}::smallint, 'Visitor', 'hi there')`);
  res.about = (await db.query(`select about from public.posts_page(null, null, 'new', ${p3})`)).rows[0].about;
  await as(pam);
  // Following only Horror doesn't bring in a Studio Ghibli post; following all of Movies does.
  await db.exec(`insert into public.topic_follows (user_id, topic_id, about) values ('${pam}', ${movies}, 'horror')`);
  res.subFollow = (await db.query(`select id from public.posts_page(null, null, 'new', null, 'mine')`)).rows.length > 0;
  await db.exec(`insert into public.topic_follows (user_id, topic_id) values ('${pam}', ${movies})`);
  res.followed = (await db.query(`select id from public.posts_page(null, null, 'new', null, 'mine')`)).rows.map((r) => Number(r.id)).join() === String(p3);
  res.followOther = await refused(`insert into public.topic_follows (user_id, topic_id) values ('${hal}', ${movies})`);
  await db.exec(`delete from public.topic_follows where user_id = '${pam}' and about = ''; select public.save_post(${p2}, true)`);
  res.savedCount = (await db.query(`select id from public.posts_page(null, null, 'new', null, 'saved')`)).rows.length;
  res.searched = [(await db.query(`select id from public.posts_page(null, null, 'new', null, 'all', 'staff  BUZZY')`)).rows.length, (await db.query(`select id from public.posts_page(null, null, 'new', null, 'all', 'buzzy carts')`)).rows.length].join();
  res.topicRow = (await db.query(`select following, cardinality(subtopics) as n from public.post_topic_list() where slug = 'movies'`)).rows[0];
  for (const who of [pam, third, sam]) {
    await as(who);
    await db.exec(`select public.report_post(${p1}, 'spam'); select public.report_post(${p1}, 'spam')`);
  }
  res.hidden = (await db.query(`select * from public.posts_page('dispos')`)).rows.length;
  res.keepRefused = await refused(`select public.keep_reported(${p1})`);
  await db.exec(`reset role; update public.profiles set role = 'moderator' where id = '${sam}'`);
  await as(sam);
  res.queue = (await db.query(`select * from public.reported_posts()`)).rows[0]?.reports;
  await db.exec(`select public.keep_reported(${p1})`);
  res.back = (await db.query(`select * from public.posts_page('dispos')`)).rows.length;
  await db.exec(`reset role; update public.profiles set role = 'member' where id = '${sam}'; insert into public.room_lockouts (user_id, kind) values ('${sam}', 'restricted')`);
  await as(sam);
  res.restricted = await refused(`select public.add_post_comment(${p2}, 'hi')`);
  await as(hal);
  res.files = await one(`select public.delete_post(${p3})`);
  await db.exec(`reset role; delete from public.room_lockouts where user_id = '${sam}'`);
  const ok = res.noTopic && res.empty && res.sale && res.otherFolder && res.ownVote && res.slur && res.notYours && res.direct && res.visitorPost
    && res.keepRefused && res.restricted && res.dispo === "Buzzy|Ithaca, NY|0|-1|false" && res.popular && res.visitor === 3 && res.visitorComments === 1
    && res.about === 'Studio Ghibli' && res.followed && res.followOther && res.topicRow.following.join() === 'horror' && res.topicRow.n === 9 && res.searched === '1,0' && res.savedCount === 1 && res.subFollow === false && res.hidden === 0 && res.queue === 3 && res.back === 1 && res.files?.length === 1 && res.words.length === 0;
  if (ok) console.log("ok  Posts: topic required, sub-topics, brands and dispos, following, saving, search, votes, comments, visitors read only, 3 reports hide, staff restore");
  else fail(`Posts wrong: ${JSON.stringify(res)}`);
}

// Posts: a thumbs up pays the writer, and the same topic opens again after the wait.
{
  const u = (n) => `00000000-0000-0000-0000-0000000001${String(n).padStart(2, "0")}`;
  const [hal, pam] = [u(0), u(1)];
  await db.exec("reset role");
  await db.exec(readFileSync(path.join(root, "supabase/migrations/20261227000045_post_points_and_wait.sql"), "utf8")); // can run twice
  const [movies, nature] = [await one(`select id from public.post_topics where slug = 'movies'`), await one(`select id from public.post_topics where slug = 'nature'`)];
  const post = (t, title) => db.query(`select public.create_post(${t}::smallint, '${title}', 'hello there') as id`).then((r) => r.rows[0].id, (e) => `${e.hint}: ${e.message}`);
  const points = async (who) => { await as(who); return Number(await one(`select balance from public.my_points()`)); };
  const tally = async (who) => (await db.query(`select sent, received from public.joint_point_tally('${who}')`)).rows[0];
  const res = {};
  const before = await points(hal);
  const halBefore = await tally(hal);
  const pamBefore = await tally(pam);
  const p1 = await post(movies, "First one");
  res.wait = await one(`select public.post_topic_wait(${movies}::smallint)`);
  res.again = await post(movies, "Too soon");
  res.otherTopic = typeof (await post(nature, "Another topic")) !== "string";
  await as(pam);
  res.someoneElse = await one(`select public.post_topic_wait(${movies}::smallint)`);
  await db.exec(`select public.vote_post(${p1}, 1::smallint)`);
  res.liked = (await points(hal)) - before;
  res.received = (await tally(hal)).received - halBefore.received;
  res.sent = (await tally(pam)).sent - pamBefore.sent;
  await as(pam);
  await db.exec(`select public.vote_post(${p1}, (-1)::smallint)`);
  res.disliked = (await points(hal)) - before;
  await db.exec(`reset role; update public.posts set created_at = now() - interval '29 minutes' where id = ${p1}`);
  await as(hal);
  res.almost = await one(`select public.post_topic_wait(${movies}::smallint)`);
  await db.exec(`reset role; update public.posts set created_at = now() - interval '30 minutes' where id = ${p1}`);
  await as(hal);
  res.later = typeof (await post(movies, "Back again")) !== "string";
  await db.exec(`reset role; update public.post_settings set minutes_between_posts = 0`);
  await as(hal);
  res.off = await one(`select public.post_topic_wait(${movies}::smallint)`);
  await db.exec(`reset role; update public.post_settings set minutes_between_posts = 30`);
  const ok = res.wait === 30 && /^topic_wait: Woah, Nelly! .* 30 minutes\.$/.test(res.again) && res.otherTopic && res.someoneElse === 0
    && res.liked === 1 && res.received === 1 && res.sent === 1 && res.disliked === 0 && res.almost === 1 && res.later && res.off === 0;
  if (ok) console.log("ok  Posts: a thumbs up earns the writer 1 Joint Point, one post per topic every 30 minutes, the wait can be changed");
  else fail(`Posts points or wait wrong: ${JSON.stringify(res)}`);
}

// Live sesh comments: each joint pays the writer 1 Joint Point, once per person, never your own.
{
  const u = (n) => `00000000-0000-0000-0000-0000000001${String(n).padStart(2, "0")}`;
  const [hal, pam] = [u(0), u(1)];
  await db.exec("reset role");
  await db.exec(readFileSync(path.join(root, "supabase/migrations/20261227000080_comment_points.sql"), "utf8")); // can run twice
  await db.exec(readFileSync(path.join(root, "supabase/migrations/20261227000081_comment_points_from_launch.sql"), "utf8"));
  const pts = async (who) => { await as(who); return (await db.query(`select * from public.my_points()`)).rows[0]; };
  const tally = async (who) => (await db.query(`select sent, received from public.joint_point_tally('${who}')`)).rows[0];
  const topic = await one(`select id from public.room_topics where name = 'Stoned Philosophy'`);
  await as(hal);
  const room = await one(`select public.start_sesh_room('Comment points', ${topic}::smallint, '{}')`);
  await db.exec(`select public.invite_to_room('${room}', '${pam}')`);
  const before = await pts(pam);
  const sentBefore = (await tally(hal)).sent;
  const cm = await one(`select public.post_room_comment('${room}', 'joint for this one')`);
  const own = await db.query(`select public.toggle_comment_like(${cm})`).then(() => false, () => true);
  await as(hal);
  await db.exec(`select public.toggle_comment_like(${cm})`);
  const twice = await db.query(`insert into public.room_comment_likes (comment_id, room_id, user_id) values (${cm}, '${room}', '${hal}')`).then(() => false, () => true);
  const sent = (await tally(hal)).sent - sentBefore;
  const liked = await pts(pam);
  const same = (await tally(pam)).received === liked.earned;
  // Joints from before the feature went live earn nothing.
  await db.exec(`reset role; update public.room_comment_likes set created_at = '2026-12-27 05:52:38+00' where comment_id = ${cm}`);
  const old = (await pts(pam)).balance - before.balance;
  // Duck points are in the profile's count.
  await db.exec(`reset role; update public.room_duck_catches set points = points + 7 where ctid = (select ctid from public.room_duck_catches where user_id = '${pam}' limit 1)`);
  await as(pam);
  const ducks = (await tally(pam)).received - before.earned;
  await db.exec(`reset role; update public.room_duck_catches set points = points - 7 where ctid = (select ctid from public.room_duck_catches where user_id = '${pam}' and points > 7 order by caught_at limit 1)`);
  await as(hal);
  await db.exec(`select public.toggle_comment_like(${cm})`);
  const back = await pts(pam);
  const direct = await db.query(`select public.points_earned('${hal}')`).then(() => false, () => true);
  await db.exec("reset role");
  const res = { own, twice, sent, plus: liked.balance - before.balance, same, old, ducks, back: back.balance - before.balance, direct };
  if (own && twice && sent === 1 && res.plus === 1 && same && old === 0 && ducks === 7 && res.back === 0 && direct) console.log("ok  live sesh comments: a joint earns the writer 1 Joint Point, once per person, never your own, none from before launch; ducks count; profile and Points Place agree");
  else fail(`Comment points wrong: ${JSON.stringify(res)}`);
}

// Sesh Room questions: 10 per topic, same question for everyone, 5 Joint Points skips it once for the room.
{
  const q1 = "00000000-0000-0000-0000-0000000009c1", q2 = "00000000-0000-0000-0000-0000000009c2";
  await db.exec("reset role");
  await db.exec(readFileSync(path.join(root, "supabase/migrations/20261227000092_room_questions.sql"), "utf8")); // can run twice, after the comment points files
  await db.exec(signUp(q1, "qhost", "1990-01-01"));
  await db.exec(signUp(q2, "qpal", "1990-01-01"));
  await db.exec(`insert into public.friendships (requester_id, addressee_id, status) values ('${q1}', '${q2}', 'accepted')`);
  const res = {};
  res.perTopic = (await db.query(`select count(*)::int as n from public.room_topics t left join public.room_questions q on q.topic_id = t.id group by t.id having count(*) <> 10`)).rows.length;
  const topic = await one(`select id from public.room_topics where name = 'Music'`);
  await as(q1);
  const room = await one(`select public.start_sesh_room('Question test', ${topic}::smallint, '{}')`);
  await db.exec(`select public.invite_to_room('${room}', '${q2}')`);
  const hostQ = (await db.query(`select * from public.room_question('${room}')`)).rows[0];
  await as(q2);
  const palQ = (await db.query(`select * from public.room_question('${room}')`)).rows[0];
  res.same = hostQ?.question === palQ?.question && hostQ?.total === 10 && hostQ?.step === 0;
  res.short = await one(`select public.skip_room_question('${room}', 0)`);
  await db.exec(`reset role; insert into public.room_duck_catches (room_id, user_id, points) values ('${room}', '${q2}', 7)`);
  await as(q2);
  res.skip = await one(`select public.skip_room_question('${room}', 0)`);
  res.again = await one(`select public.skip_room_question('${room}', 0)`); // a double tap
  const after = (await db.query(`select * from public.room_question('${room}')`)).rows[0];
  res.moved = after?.step === 1 && after?.question !== palQ?.question;
  res.left = (await db.query(`select balance from public.my_points()`)).rows[0].balance;
  await db.exec(`reset role; update public.sesh_rooms set question_at = now() - interval '11 minutes' where id = '${room}'`);
  await as(q1);
  res.timed = (await db.query(`select step from public.room_question('${room}')`)).rows[0]?.step;
  res.direct = await db.query(`update public.sesh_rooms set question_offset = 9 where id = '${room}'`).then((r) => r.affectedRows ?? 0, () => 0);
  await db.exec("reset role");
  if (res.perTopic === 0 && res.same && res.short === "short:5" && res.skip === "ok" && res.again === "moved" && res.moved && res.left === 2 && res.timed === 3 && res.direct === 0) console.log("ok  Sesh Room questions: 10 per topic, everyone sees the same one, every 5 minutes, 5 Joint Points skips it once");
  else fail(`Sesh Room questions wrong: ${JSON.stringify(res)}`);
}

// Report review page: only moderators and admins, never about yourself, and every action does what it says.
{
  const ids = Object.fromEntries(["rhost", "rbad", "rkind", "rmod", "radmin"].map((n, i) => [n, `00000000-0000-0000-0000-0000000005${i}0`]));
  const { rhost, rbad, rkind, rmod, radmin } = ids;
  await db.exec("reset role; update public.invite_settings set invite_only = false");
  for (const [n, u] of Object.entries(ids)) await db.exec(signUp(u, n, "1990-01-01"));
  await db.exec(`update public.invite_settings set invite_only = true;
    delete from public.room_reports; delete from public.post_reports; delete from public.contact_messages;
    update public.profiles set role = 'moderator' where id = '${rmod}'; update public.profiles set role = 'admin' where id = '${radmin}'`);
  const topic = await one("select min(id) from public.room_topics");
  const openRoom = async (host) => {
    await as(host);
    const room = await one(`select public.start_sesh_room('Report test', ${topic}::smallint)`);
    await db.exec(`select public.set_room_privacy('${room}', false)`);
    return room;
  };
  const report = async (by, room, who, kind = "person") => {
    await as(by);
    await db.exec(`insert into public.room_reports (room_id, reporter_id, reported_id, kind, reason) values ('${room}', '${by}', '${who}', '${kind}', 'Spamming')`);
  };
  const queue = async (who) => { await as(who); return (await db.query("select * from public.mod_sesh_reports()")).rows; };
  const list = (r) => `'{${r.report_ids.join(",")}}'`;
  const saw = {};

  let room = await openRoom(rhost);
  await as(rbad);
  await db.exec(`select public.post_room_comment('${room}', 'annoying words')`);
  await report(rkind, room, rbad);
  await report(rhost, room, rbad);
  await expectError(`insert into public.room_reports (room_id, reporter_id, reported_id, kind, reason) values ('${room}', '${rhost}', '${rbad}', 'nudity_check', 'x')`, "a fake nudity check about someone else");
  await expectError(`insert into public.room_reports (room_id, reporter_id, reported_id, kind, reason, created_at) values ('${room}', '${rhost}', '${rbad}', 'person', 'x', now())`, "backdating a report");
  // Members get nothing from any of it.
  await as(rkind);
  saw.member = [];
  for (const f of ["mod_sesh_reports", "reported_posts", "mod_messages", "mod_lockouts", "mod_history"]) saw.member.push((await db.query(`select * from public.${f}()`)).rows.length);
  saw.member.push((await db.query("select * from public.room_reports")).rows.length, await one("select public.mod_open_count()"));
  const all = (await db.query("reset role").then(() => db.query("select array_agg(id) as ids from public.room_reports"))).rows[0].ids.join(",");
  await as(rkind);
  await expectError("select * from public.mod_actions", "a member reading what the team did");
  await expectError(`select public.settle_sesh_report('{${all}}', 'dismiss')`, "a member settling a report");
  await expectError(`select public.lift_lockout('${rbad}')`, "a member lifting a lockout");
  await expectError(`select public.admin_room_lockout('${rbad}', 3, 'x')`, "a member locking someone out");
  await expectError(`select public.mod_lock_out('${rbad}', 3, 'x')`, "calling the lockout helper directly");
  await expectError(`select public.settle_message(1)`, "a member settling a message");
  await expectError(`select public.settle_post_report(1, null, 'delete')`, "a member settling a post report");
  await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false); set role anon");
  await expectError("select * from public.mod_sesh_reports()", "a visitor reading reports");
  await expectError("select * from public.room_reports", "a visitor reading the reports table");

  // Two reports about one person make one card with their comments; warn, then it's gone and written down.
  let q = await queue(rmod);
  saw.card = [q.length, q[0].reporters, q[0].room_live, q[0].comments[0]?.body, q[0].username, await one("select public.mod_open_count()")];
  await db.exec(`select public.settle_sesh_report(${list(q[0])}, 'warn', null, 'first time')`);
  await expectError(`select public.settle_sesh_report(${list(q[0])}, 'dismiss')`, "settling the same report twice");
  saw.warned = [(await queue(rmod)).length, (await db.query("select action, note from public.mod_history()")).rows[0].note];

  // Remove: out of that sesh and can't walk back in.
  await report(rkind, room, rbad);
  q = await queue(rmod);
  await db.exec(`select public.settle_sesh_report(${list(q[0])}, 'remove')`);
  await as(rbad);
  saw.removed = [q[0].past_actions, await one(`select public.room_join_check('${room}')`)];

  // Lock out someone who's hosting: their sesh ends and they can't start another, until it's lifted.
  const bads = await openRoom(rbad);
  await report(rkind, bads, rbad);
  q = await queue(rmod);
  await expectError(`select public.settle_sesh_report(${list(q[0])}, 'remove')`, "removing the host from their own sesh");
  await expectError(`select public.settle_sesh_report(${list(q[0])}, 'lockout', 0)`, "a lockout of no days");
  const out = (await db.query(`select * from public.settle_sesh_report(${list(q[0])}, 'lockout', 7)`)).rows[0];
  const locks = (await db.query("select username, ends_at, set_by from public.mod_lockouts()")).rows;
  await as(rbad);
  saw.locked = [out.ended[0] === bads, locks.length, locks[0].set_by, Math.round((new Date(locks[0].ends_at) - Date.now()) / 864e5), await one("select public.room_locked_out()")];
  await expectError(`select public.start_sesh_room('Again', ${topic}::smallint)`, "starting a sesh while locked out");
  await db.exec(`insert into public.contact_messages (user_id, reason, subject, body) values ('${rbad}', 'Banned from a Sesh Room', 'Sorry', 'My bad')`);
  await as(rmod);
  const msg = (await db.query("select * from public.mod_messages()")).rows[0];
  await db.exec(`select public.lift_lockout('${rbad}'); select public.settle_message(${msg.id})`);
  saw.lifted = [msg.locked, (await db.query("select * from public.mod_messages()")).rows.length, await one(`select public.room_locked_out('${rbad}')`)];

  // Reports about the team: hidden from the moderator they're about, admins only for the rest.
  await report(rkind, room, rmod);
  await report(rkind, room, radmin);
  saw.ownHidden = (await queue(rmod)).map((r) => r.username).join();
  saw.ownTable = (await db.query("select * from public.room_reports where handled_at is null")).rows.length;
  const aboutAdmin = (await queue(rmod))[0];
  await expectError(`select public.settle_sesh_report(${list(aboutAdmin)}, 'lockout', 1)`, "a moderator locking out an admin");
  await expectError(`select public.admin_room_lockout('${radmin}', 1, 'x')`, "a moderator locking out an admin the old way");
  q = await queue(radmin);
  const aboutMod = q.find((r) => r.username === "rmod");
  await as(rmod);
  await expectError(`select public.settle_sesh_report(${list(aboutMod)}, 'dismiss')`, "a moderator dismissing a report about themselves");
  await as(radmin);
  await db.exec(`select public.settle_sesh_report(${list(aboutMod)}, 'end_room')`);
  await db.exec(`select public.settle_sesh_report(${list(q.find((r) => r.username === "radmin"))}, 'dismiss')`);
  saw.team = [(await queue(radmin)).length];
  await db.exec("reset role");
  saw.team.push(await one(`select status from public.sesh_rooms where id = '${room}'`));

  // Posts: keep shows it again; delete and restrict also stops them from posting.
  const post = async (title) => Number(await one(`insert into public.posts (user_id, topic_id, title, body, hidden_at) values ('${rbad}', (select min(id) from public.post_topics), '${title}', 'words', now()) returning id`));
  const keepMe = await post("Keep me"), dropMe = await post("Drop me");
  await db.exec(`insert into public.post_reports (post_id, reporter_id, reason) values (${keepMe}, '${rkind}', 'spam'), (${dropMe}, '${rkind}', 'racist')`);
  await as(rmod);
  await db.exec(`select public.keep_reported(${keepMe}); select public.settle_post_report(${dropMe}, null, 'delete_restrict')`);
  saw.posts = [(await db.query("select * from public.reported_posts()")).rows.length, await one("select no_posts from public.mod_lockouts()"), await one("select public.mod_open_count()")];
  await db.exec("reset role");
  saw.posts.push(await one(`select hidden_at is null from public.posts where id = ${keepMe}`), await one(`select count(*)::int from public.posts where id = ${dropMe}`));
  await as(rbad);
  saw.notices = Number(await one("select count(*) from public.user_notices"));
  await expectError(`select public.report_post(${keepMe}, 'spam')`, "using Posts while restricted");
  await db.exec(`reset role; delete from auth.users where id in (${Object.values(ids).map((u) => `'${u}'`).join()})`);
  const got = JSON.stringify(saw);
  const want = JSON.stringify({
    member: [0, 0, 0, 0, 0, 0, null], card: [1, 2, true, "annoying words", "rbad", 1], warned: [0, "first time"], removed: [1, "kicked"],
    locked: [true, 1, "rmod", 7, true], lifted: [true, 0, false], ownHidden: "radmin", ownTable: 1, team: [0, "ended"],
    posts: [0, true, 0, true, 0], notices: 4,
  });
  if (got === want) console.log("ok  report review: moderators and admins only, never about yourself, and warn, remove, lock out, end, keep and delete all work");
  else fail(`report review wrong:\n  got  ${got}\n  want ${want}`);
}

// Request a topic: 3 different people ask, then a moderator adds it; admins can add sooner.
{
  const ids = [1, 2, 3, 4, 5].map((n) => `00000000-0000-0000-0000-0000000009d${n}`);
  await db.exec("reset role");
  for (let i = 0; i < ids.length; i++) await db.exec(signUp(ids[i], `topicfan${i}`, "1990-01-01"));
  const [a, b, c, mod, adm] = ids;
  await db.exec(`update public.profiles set role = 'moderator' where id = '${mod}'; update public.profiles set role = 'admin' where id = '${adm}';`);
  const res = {};
  await as(a);
  res.first = await one(`select public.request_room_topic('Late Night Talks')`);
  res.again = await one(`select public.request_room_topic('late-night   talks!')`);
  res.exists = await one(`select public.request_room_topic('music')`);
  res.slur = await db.query(`select public.request_room_topic('selling zips venmo me')`).then(() => false, () => true);
  res.memberList = (await db.query(`select * from public.room_topic_request_list()`)).rows.length;
  await as(b);
  res.second = await one(`select public.request_room_topic('Late night talks')`);
  await as(mod);
  res.early = await one(`select public.decide_room_topic('late night talks', true)`);
  res.modList = (await db.query(`select name, asks from public.room_topic_request_list()`)).rows.map((r) => `${r.name}|${r.asks}`).join(",");
  await as(c);
  res.third = await one(`select public.request_room_topic('LATE NIGHT TALKS')`);
  res.memberDecide = await db.query(`select public.decide_room_topic('late night talks', true)`).then(() => false, () => true);
  await as(mod);
  res.added = await one(`select public.decide_room_topic('late night talks', true)`);
  res.topic = Number(await one(`select count(*) from public.room_topics where name = 'Late Night Talks'`));
  await as(a);
  res.notice = (await db.query(`select title from public.user_notices where kind = 'topic_request'`)).rows.map((r) => r.title).join(",");
  res.nowExists = await one(`select public.request_room_topic('Late Night Talks')`);
  res.other = await one(`select public.request_room_topic('Plant Swaps')`);
  await as(adm);
  res.adminEarly = await one(`select public.decide_room_topic('plant swaps', true)`);
  await as(b);
  res.declineAsk = await one(`select public.request_room_topic('Bad Idea Topic')`);
  await as(mod);
  res.declined = await one(`select public.decide_room_topic('bad idea topic', false)`);
  await as(c);
  res.afterDecline = await one(`select public.request_room_topic('bad idea topic')`);
  await db.exec("reset role");
  const ok = res.first === "requested:1:3" && res.again === "already" && res.exists === "exists" && res.slur && res.memberList === 0
    && res.second === "requested:2:3" && res.early === "needs_more" && res.modList === "Late Night Talks|2" && res.third === "requested:3:3"
    && res.memberDecide && res.added === "added" && res.topic === 1 && res.notice === "Your topic was added!" && res.nowExists === "exists"
    && res.other === "requested:1:3" && res.adminEarly === "added" && res.declineAsk === "requested:1:3" && res.declined === "declined" && res.afterDecline === "declined";
  if (ok) console.log("ok  request a topic: 3 asks + a moderator adds it, admins can add sooner, duplicates and bad words caught, askers told");
  else fail(`Topic requests wrong: ${JSON.stringify(res)}`);
}

// Live Sesh schedule: hosts schedule a sesh, everyone signed in sees it with friends marked, "I'm in" toggles.
{
  const ids = [1, 2, 3].map((n) => `00000000-0000-0000-0000-0000000009e${n}`);
  await db.exec("reset role");
  for (let i = 0; i < ids.length; i++) await db.exec(signUp(ids[i], `schedfan${i}`, "1990-01-01"));
  const [host, pal, other] = ids;
  await db.exec(`insert into public.friendships (requester_id, addressee_id, status) values ('${host}', '${pal}', 'accepted')`);
  const music = await one(`select id from public.room_topics where name = 'Music'`);
  const art = await one(`select id from public.room_topics where name = 'Artistic'`);
  const res = {};
  await as(host);
  res.tooSoon = await db.query(`select public.schedule_sesh('Album night', ${music}::smallint, now() + interval '2 minutes')`).then(() => false, () => true);
  res.sale = await db.query(`select public.schedule_sesh('zips for sale venmo me', ${music}::smallint, now() + interval '1 day')`).then(() => false, () => true);
  const s1 = await one(`select public.schedule_sesh('Album night', ${music}::smallint, now() + interval '1 day')`);
  await db.exec(`select public.schedule_sesh('Sketch and chill', ${art}::smallint, now() + interval '2 days')`);
  await db.exec(`select public.schedule_sesh('Third', ${art}::smallint, now() + interval '3 days')`);
  res.fourth = await db.query(`select public.schedule_sesh('Fourth', ${art}::smallint, now() + interval '4 days')`).then(() => false, () => true);
  res.selfIn = await db.query(`select public.toggle_sesh_interest('${s1}')`).then(() => false, () => true);
  await as(pal);
  res.palSees = (await db.query(`select title, is_friend from public.upcoming_seshes(${music}::smallint)`)).rows.map((r) => `${r.title}|${r.is_friend}`).join(",");
  res.palIn = await one(`select public.toggle_sesh_interest('${s1}')`);
  await as(other);
  res.otherSees = (await db.query(`select title, is_friend from public.upcoming_seshes()`)).rows.map((r) => `${r.title}|${r.is_friend}`).join(",");
  res.otherCancel = await db.query(`select public.cancel_scheduled_sesh('${s1}')`).then(() => (true), () => true);
  res.otherTable = await db.query(`select * from public.sesh_schedule`).then(() => false, () => true);
  await as(host);
  res.count = (await db.query(`select interested, is_mine from public.upcoming_seshes(${music}::smallint)`)).rows.map((r) => `${r.interested}|${r.is_mine}`).join(",");
  await db.exec(`select public.cancel_scheduled_sesh('${s1}')`);
  res.afterCancel = (await db.query(`select title from public.upcoming_seshes()`)).rows.map((r) => r.title).join(",");
  await db.exec("reset role");
  const ok = res.tooSoon && res.sale && res.fourth && res.selfIn && res.palSees === "Album night|true" && res.palIn === true
    && res.otherSees === "Album night|false,Sketch and chill|false,Third|false" && res.otherTable && res.count === "1|true" && res.afterCancel === "Sketch and chill,Third";
  if (ok) console.log("ok  Live Sesh schedule: countdowns by topic for everyone signed in, friends marked, I'm in, 3 per host, only the host cancels");
  else fail(`Sesh schedule wrong: ${JSON.stringify(res)}`);
}

// Open seshes: any member can watch and chat; only the host's invites get on camera; private stays private.
{
  const ids = [1, 2, 3, 4].map((n) => `00000000-0000-0000-0000-0000000009f${n}`);
  await db.exec("reset role");
  for (let i = 0; i < ids.length; i++) await db.exec(signUp(ids[i], `openfan${i}`, "1990-01-01"));
  const [host, stranger, banned, pal] = ids;
  await db.exec(`insert into public.friendships (requester_id, addressee_id, status) values ('${host}', '${pal}', 'accepted')`);
  const topic = await one(`select id from public.room_topics where name = 'Music'`);
  const res = {};
  await as(host);
  const room = await one(`select public.start_sesh_room('Open jam', ${topic}::smallint, '{}')`);
  await as(stranger);
  res.privateFirst = await one(`select public.room_join_check('${room}')`);
  await as(host);
  await db.exec(`select public.set_room_privacy('${room}', false)`);
  await db.exec(`select public.ban_from_rooms('${room}', '${banned}', 'jerk')`).catch(() => null);
  await as(stranger);
  res.strangerJoin = await one(`select public.room_join_check('${room}')`);
  res.strangerCam = await one(`select public.room_camera_ok('${room}')`);
  res.strangerSees = (await db.query(`select title from public.live_sesh_rooms()`)).rows.map((r) => r.title).includes("Open jam");
  res.strangerChat = await db.query(`select public.post_room_comment('${room}', 'hey all')`).then(() => true, () => false);
  res.strangerPrivacy = await db.query(`select public.set_room_privacy('${room}', true)`).then(() => false, () => true);
  await as(banned);
  res.bannedJoin = await one(`select public.room_join_check('${room}')`);
  await as(host);
  res.invite = await one(`select public.invite_viewer('${room}', '${stranger}')`);
  await as(stranger);
  res.camAfter = await one(`select public.room_camera_ok('${room}')`);
  await as(host);
  await db.exec(`select public.set_room_privacy('${room}', true)`);
  await as(pal);
  res.palPrivate = await one(`select public.room_join_check('${room}')`);
  await db.exec(`reset role; update public.video_usage set person_minutes = 999999`);
  await as(host);
  await db.exec(`select public.set_room_privacy('${room}', false)`);
  await as(pal);
  res.paused = await one(`select public.room_join_check('${room}')`);
  await db.exec(`reset role; update public.video_usage set person_minutes = 0`);
  await as(host);
  const sched = await one(`select public.schedule_sesh('Open later', ${topic}::smallint, now() + interval '1 day')`);
  res.schedOpen = (await db.query(`select is_private from public.upcoming_seshes() where id = '${sched}'`)).rows[0]?.is_private === false;
  await db.exec("reset role");
  const ok = res.privateFirst === "not_invited" && res.strangerJoin === "guest" && res.strangerCam === false && res.strangerSees && res.strangerChat
    && res.strangerPrivacy && res.bannedJoin === "banned" && res.invite === "invited" && res.camAfter === true && res.palPrivate === "not_invited"
    && res.paused === "paused" && res.schedOpen;
  if (ok) console.log("ok  open seshes: anyone can watch and chat, only invites go on camera, bans hold, private stays private, open joins pause at the video cap");
  else fail(`Open seshes wrong: ${JSON.stringify(res)}`);
}

// Bonus ducks: fast ducks pay 1 Joint Point after 5 minutes, 2+ people, one per 3 minutes, 10 a day.
{
  const ids = [1, 2].map((n) => `00000000-0000-0000-0000-000000000a1${n}`);
  await db.exec("reset role");
  for (let i = 0; i < ids.length; i++) await db.exec(signUp(ids[i], `duckfan${i}`, "1990-01-01"));
  const [host, pal] = ids;
  await db.exec(`insert into public.friendships (requester_id, addressee_id, status) values ('${host}', '${pal}', 'accepted')`);
  const topic = await one(`select id from public.room_topics where name = 'Music'`);
  const res = {};
  await as(host);
  const room = await one(`select public.start_sesh_room('Duck test', ${topic}::smallint, '{}')`);
  await db.exec(`select public.invite_to_room('${room}', '${pal}')`);
  await as(pal);
  res.early = await one(`select public.catch_bonus_duck('${room}')`);
  await db.exec(`reset role; update public.sesh_rooms set started_at = now() - interval '10 minutes', on_camera = 1, watching = 0 where id = '${room}'`);
  await as(pal);
  res.alone = await one(`select public.catch_bonus_duck('${room}')`);
  await db.exec(`reset role; update public.sesh_rooms set on_camera = 2 where id = '${room}'`);
  await as(pal);
  const before = (await db.query(`select earned from public.my_points()`)).rows[0].earned;
  res.first = await one(`select public.catch_bonus_duck('${room}')`);
  res.quick = await one(`select public.catch_bonus_duck('${room}')`);
  await db.exec(`reset role; update public.room_duck_catches set caught_at = now() - interval '4 minutes' where user_id = '${pal}' and duck >= 100`);
  await as(pal);
  res.second = await one(`select public.catch_bonus_duck('${room}')`);
  res.plus = (await db.query(`select earned from public.my_points()`)).rows[0].earned - before;
  // Bonus ducks don't use up the 15 regular ducks a day.
  res.regular = await one(`select public.catch_room_duck('${room}', 1::smallint)`);
  await db.exec("reset role");
  const ok = res.early === "too_soon" && res.alone === "alone" && res.first === "caught" && res.quick === "wait" && res.second === "caught" && res.plus === 2 && res.regular === "caught";
  if (ok) console.log("ok  bonus ducks: 1 Joint Point after 5 minutes with 2+ people, one per 3 minutes, separate from the regular ducks");
  else fail(`Bonus ducks wrong: ${JSON.stringify(res)}`);
}

// Sesh Room borders: only ones you bought can be used; none is the default.
{
  const u = "00000000-0000-0000-0000-0000000009b1";
  await db.exec(`reset role;`);
  await db.exec(signUp(u, "bordertest", "1990-01-01"));
  const gold = await one(`select id from public.shop_items where kind = 'sesh_border' and style = 'gold'`);
  const count = Number(await one(`select count(*) from public.shop_items where kind = 'sesh_border'`));
  await as(u);
  const notOwned = await one(`select public.set_sesh_border(${gold}::smallint)`);
  await db.exec(`reset role; insert into public.point_purchases (user_id, item_id, price) values ('${u}', ${gold}, 0)`);
  await as(u);
  const owned = await one(`select public.set_sesh_border(${gold}::smallint)`);
  const style = await one(`select style from public.my_sesh_border()`);
  const cleared = await one(`select public.set_sesh_border(null)`);
  const none = (await db.query(`select * from public.my_sesh_border()`)).rows.length;
  await db.exec(`reset role;`);
  if (count === 8 && notOwned === "not_owned" && owned === "ok" && style === "gold" && cleared === "ok" && none === 0) console.log("ok  Sesh Room borders: 8 for sale, only owned ones can be used, none by default");
  else fail(`Sesh Room borders wrong: ${JSON.stringify({ count, notOwned, owned, style, cleared, none })}`);
}

// Sesh Rooms text check: word by word, so normal sentences pass but slurs and selling don't.
{
  const p = async (t) => one(`select coalesce(public.room_text_problem('${t.replaceAll("'", "''")}'), 'ok')`);
  const fine = await p("Let's pick a strain");
  const sale = await p("dm me, $40 an eighth on venmo");
  if (fine === "ok" && sale !== "ok") console.log("ok  Sesh Rooms text: word-by-word slur check, sale talk still blocked");
  else fail(`Sesh Rooms text check wrong: ${JSON.stringify({ fine, sale })}`);
}

// My List to Try clouds: usual terpenes (top 3) and the feelings they bring, for signed-in people only.
{
  await db.exec("reset role");
  const id = (await db.query(`insert into public.strains (name) values ('Facts Test Kush') returning id`)).rows[0].id;
  await db.exec(`insert into public.terpene_observations (strain_id, terpene_id, rank, source)
    select ${id}, t.id, x.rank, 'lab' from (values ('Limonene', 1), ('Myrcene', 2), ('Linalool', 3), ('Ocimene', 4)) x(name, rank)
    join public.terpenes t on t.name = x.name`);
  await db.exec("set role authenticated");
  const rows = (await db.query(`select * from public.strain_facts(array[${id}, -1])`)).rows;
  await db.exec("reset role; set role anon");
  let visitor = false;
  try { await db.query(`select * from public.strain_facts(array[${id}])`); } catch { visitor = true; }
  await db.exec("reset role");
  const names = rows[0]?.terpenes.map((t) => t.name).join();
  if (rows.length === 1 && names === "Limonene,Myrcene,Linalool" && rows[0].effects.length > 0 && rows[0].effects.length <= 6 && visitor) console.log("ok  strain facts: top 3 terpenes in order with feelings, signed-in only");
  else fail(`strain facts wrong: ${JSON.stringify({ rows, visitor })}`);
}

// "Picked for you": what gets a strain on the list, what keeps it off, and what stays private.
{
  const one = async (sql) => Object.values((await db.query(sql)).rows[0])[0];
  const as = (who) => db.exec(`reset role; set role authenticated; select set_config('request.jwt.claim.sub', '${who}', false);`);
  const uid = (i) => `00000000-0000-0000-0000-0000000005${String(i).padStart(2, "0")}`;
  await db.exec("reset role; update public.invite_settings set invite_only = false");
  for (let i = 0; i < 5; i++) await db.exec(signUp(uid(i), `picks_${i}`, "1990-01-01"));
  await db.exec("update public.invite_settings set invite_only = true");
  // Made-up strains with two lab reports each, except "Once", which has one.
  const strain = {};
  const lab = async (name, terpenes, reports = 2) => {
    strain[name] = Number(await one(`insert into public.strains (name) values ('Zz ${name}') returning id`));
    for (let r = 1; r <= reports; r++) for (const [i, t] of terpenes.entries()) {
      await db.exec(`insert into public.terpene_observations (strain_id, brand, terpene_id, rank, source)
        select ${strain[name]}, 'Lab ${r}', id, ${i + 1}, 'lab' from public.terpenes where name = '${t}'`);
    }
  };
  await lab("Match", ["Cedrene", "Guaiol", "Borneol"]);
  await lab("Loved", ["Cedrene", "Guaiol", "Fenchol"]);
  await lab("Twin", ["Cedrene", "Guaiol", "Elemene"]);
  await lab("Listed", ["Cedrene", "Guaiol", "Phytol"]);
  await lab("Once", ["Cedrene", "Guaiol", "Sabinene"], 1);
  await lab("Fans", ["Nerolidol", "Camphene", "Geraniol"]);
  await lab("Same A", ["Cedrene", "Sabinene", "Phytol"]);
  await lab("Same B", ["Cedrene", "Sabinene", "Phytol"]);
  await lab("Same C", ["Cedrene", "Sabinene", "Phytol"]);

  await as(uid(0));
  const picks = async (goals = "{}") => (await db.query(`select * from public.picked_for_you('${goals}', 24)`)).rows;
  const names = (rows) => rows.filter((r) => r.name.startsWith("Zz ")).map((r) => r.name.slice(3));
  const blank = (await picks()).length;
  const forSleep = await picks("{Sleepy}");
  await db.exec(`reset role; insert into public.profile_picks (user_id, kind, activity_id, rank) select '${uid(0)}', 'activity', id, 1 from public.activities where name = 'Dance'`);
  await as(uid(0));
  const danceOnly = (await picks()).length;
  const sleepAndDance = await picks("{Sleepy}");
  await db.exec(`delete from public.profile_picks where user_id = '${uid(0)}' and kind = 'activity'`);
  if (danceOnly === 0 && sleepAndDance.map((r) => r.name).join() !== forSleep.map((r) => r.name).join()) console.log("ok  Picked for you: activities change the order, but never pick a strain by themselves");
  else fail(`activities in Picked for you wrong: ${danceOnly}`);
  const sleepOk = forSleep.length > 0 && forSleep.every((r) => r.feelings.join() === "Sleepy");
  await db.exec(`insert into public.profile_picks (user_id, kind, terpene_id, rank)
    select '${uid(0)}', 'terpene', id, case name when 'Cedrene' then 1 else 2 end from public.terpenes where name in ('Cedrene', 'Guaiol')`);
  await db.exec(`insert into public.strain_logs (user_id, strain_id, hearts) values ('${uid(0)}', ${strain.Loved}, 5)`);
  await db.exec(`insert into public.try_list (user_id, strain_id) values ('${uid(0)}', ${strain.Listed})`);
  await db.exec(`insert into public.user_preferences (user_id, consumption_methods) values ('${uid(0)}', '{roll}')`);
  const mine = await picks();
  const got = names(mine);
  const similar = mine.find((r) => r.name === "Zz Twin")?.similar_to;
  // Two members who smoke isn't enough to say so; three is. An edible fan never counts.
  const fansOf = async () => (await picks()).find((r) => r.name === "Zz Fans")?.method_fans ?? null;
  await db.exec("reset role");
  await db.exec(`insert into public.profile_picks (user_id, kind, terpene_id, rank) select '${uid(0)}', 'terpene', id, 3 from public.terpenes where name = 'Nerolidol'`);
  const fan = (i, way) => db.exec(`reset role; insert into public.user_preferences (user_id, consumption_methods) values ('${uid(i)}', '{${way}}');
    insert into public.strain_logs (user_id, strain_id, hearts) values ('${uid(i)}', ${strain.Fans}, 5)`);
  await fan(1, "bowl"); await fan(2, "pipe"); await fan(3, "edible");
  await as(uid(0));
  const two = await fansOf();
  await fan(4, "roll");
  await as(uid(0));
  const three = await fansOf();
  await db.exec("reset role; set role anon");
  await expectError("select * from public.picked_for_you()", "picks for a visitor");
  await db.exec(`reset role; delete from auth.users where id::text like '00000000-0000-0000-0000-0000000005%'; delete from public.strains where name like 'Zz %'`);
  const result = JSON.stringify({ blank, sleepOk, has: ["Match", "Twin"].every((n) => got.includes(n)), kept: ["Loved", "Listed", "Once"].filter((n) => got.includes(n)),
    same: got.filter((n) => n.startsWith("Same")).length, similar, two, three });
  if (result === JSON.stringify({ blank: 0, sleepOk: true, has: true, kept: [], same: 2, similar: "Zz Loved", two: null, three: 3 })) console.log("ok  Picked for you: fits their terpenes, feelings and ratings, skips tried and listed strains, and keeps small counts private");
  else fail(`Picked for you wrong: ${result} (${got})`);
}

// Discover: popular strains, by feeling, my circle, stats; viewer's tried / favorite / to-try flags.
{
  await db.exec(`reset role;`);
  const happy = await one(`select id from public.effects where name = 'Happy'`);
  const dlog = await one(`insert into public.strain_logs (user_id, strain_id, hearts, logged_on, type, dispensary_name) values ('${b}', 3, 4, current_date, 'hybrid', 'Discover Shop') returning id`);
  await db.exec(`insert into public.log_tags (log_id, kind, effect_id) values (${dlog}, 'effect', ${happy})`);
  await db.exec(`insert into public.try_list (user_id, strain_id) values ('${a}', 3) on conflict do nothing`);
  await as(a);
  const pop = (await db.query(`select strain_id, tried, on_list, latest from public.discover_strains('popular')`)).rows;
  const feel = (await db.query(`select strain_id from public.discover_strains('feeling', null, 'happy')`)).rows.map((r) => Number(r.strain_id));
  const name3 = await one(`select name from public.strains where id = 3`);
  const found = (await db.query(`select strain_id from public.discover_strains('popular', '${name3.slice(0, 4).replace(/'/g, "''")}')`)).rows.map((r) => Number(r.strain_id));
  const stats = (await db.query(`select label from public.discover_stats()`)).rows.map((r) => r.label);
  const feelings = (await db.query(`select name from public.discover_feelings()`)).rows.map((r) => r.name);
  const row3 = pop.find((r) => Number(r.strain_id) === 3);
  await db.exec(`reset role;`);
  const ok = row3 && row3.on_list === true && Number(row3.latest?.strain_id) === 3 && row3.latest.username && Array.isArray(row3.latest.effects) && feel.includes(3) && found.includes(3) && stats.includes("Logs this week") && stats.includes("Top shop") && feelings.includes("Happy");
  if (ok) console.log("ok  discover: popular, by feeling, search, stats, to-try flag, who posted last");
  else fail(`discover wrong: ${JSON.stringify({ row3, feel, found, stats, feelings })}`);
}

// Suggested dispos: someone else's recent log at a licensed shop; not mine, not typed-in shops, not old logs.
{
  await db.exec("reset role");
  const id = (await db.query(`insert into public.strains (name) values ('Dispo Test Haze') returning id`)).rows[0].id;
  const shop = (await db.query(`select id, name, city, state from public.dispensaries where source_id is not null and lat is not null order by id limit 1`)).rows[0];
  const q = (v) => `'${String(v).replace(/'/g, "''")}'`;
  const at = `${q(shop.name)}, ${q(shop.city)}, ${q(shop.state)}`;
  const add = (who, when, where) => `insert into public.strain_logs (user_id, strain_id, logged_on, dispensary_name, dispensary_city, dispensary_state) values ('${who}', ${id}, ${when}, ${where});`;
  await db.exec(add(b, "current_date - 90", at) + add(b, "current_date - 5", at) + add(b, "current_date - 9", at) + add(b, "current_date", "'My Buddy Mike', 'Albany', 'NY'") + add(a, "current_date", at));
  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${a}'`);
  const rows = (await db.query(`select *, current_date - logged_on as days from public.strain_shops(array[${id}])`)).rows;
  await db.exec("reset role; set role anon");
  let visitor = false;
  try { await db.query(`select * from public.strain_shops(array[${id}])`); } catch { visitor = true; }
  await db.exec("reset role");
  if (rows.length === 1 && rows[0].shop === shop.name && rows[0].days === 5 && visitor) console.log("ok  suggested dispos: latest recent log by someone else at a licensed shop, signed-in only");
  else fail(`suggested dispos wrong: ${JSON.stringify({ rows, visitor })}`);
}

// Team accounts (the old 420Bot accounts): fresh start and rename both work, run twice without doubling,
// posts people have commented on stay, and demo-remove.sql takes them out.
{
  await db.exec("reset role");
  const migration = readFileSync(path.join(root, "supabase/migrations/20261227000090_team_accounts.sql"), "utf8");
  const file = readFileSync(path.join(root, "supabase/team-posts.sql"), "utf8");
  const remove = readFileSync(path.join(root, "supabase/demo-remove.sql"), "utf8");
  const names = ["tratra", "bucky", "jake_the_snake", "SmokinSid", "eagleGolfer", "CoolGuy"];
  const totals = async () => (await db.query(`select (select count(*) from public.posts)::int as posts, (select count(*) from public.strain_logs)::int as logs, (select count(*) from public.profiles)::int as people,
    (select count(*) from public.friendships)::int as friends`)).rows[0];
  const refused = (sql) => db.query(sql).then(() => false, (e) => e.message);
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const before = await totals();
  await db.exec(migration); // safe to run twice

  // A site that never had 420Bot.
  await db.exec(file);
  const once = await totals();
  await db.exec(file);
  const twice = await totals();
  const blocked = (await db.query(`select p.title, public.post_text_problem(concat_ws(' . ', p.title, p.body)) as why from public.posts p join public.profiles u on u.id = p.user_id where u.is_demo`)).rows.filter((r) => r.why);
  const perTopic = await one(`select max(n)::int from (select count(*) as n from public.posts p join public.profiles u on u.id = p.user_id where u.is_demo group by p.topic_id) x`);

  // Posting as a team account: admins only, never naming a real brand or shop.
  const sid = await one(`select id from public.profiles where username = 'SmokinSid'`);
  const topicId = async (slug) => one(`select id from public.post_topics where slug = '${slug}'`);
  const [anime, brandTopic] = [await topicId("anime"), await topicId("brands")];
  const role = await one(`select role from public.profiles where id = '${a}'`);
  await db.exec(`update public.profiles set role = 'member' where id = '${a}'`);
  await as(a);
  const memberList = (await db.query(`select * from public.bot_accounts()`)).rows.length;
  const memberPost = await refused(`select public.create_bot_post('${sid}', ${anime}::smallint, 'Not allowed', 'hello')`);
  await db.exec(`reset role; update public.profiles set role = 'admin' where id = '${a}'`);
  await as(a);
  const adminList = (await db.query(`select username from public.bot_accounts()`)).rows.map((r) => r.username);
  const asReal = await refused(`select public.create_bot_post('${b}', ${anime}::smallint, 'As a real person', 'hello')`);
  const review = await refused(`select public.create_bot_post('${sid}', ${brandTopic}::smallint, 'Great stuff', 'hello', 'Fernway')`);
  const asOther = await refused(`select public.create_team_comment('${b}', (select max(id) from public.posts), 'hello')`);
  const made = await one(`select public.create_bot_post('${sid}', ${anime}::smallint, 'What are we watching?', 'hello')`);
  const said = await one(`select public.create_team_comment('${sid}', ${made}, 'Cowboy Bebop')`);
  const badWords = await refused(`select public.create_team_comment('${sid}', ${made}, 'hit me up on cashapp')`);
  await db.exec(`reset role; update public.profiles set role = 'member' where id = '${a}'`);
  await as(a);
  const memberComment = await refused(`select public.create_team_comment('${sid}', ${made}, 'Not allowed')`);
  await db.exec(`reset role; update public.profiles set role = '${role}' where id = '${a}'`);
  const madeBy = await one(`select user_id from public.posts where id = ${made}`);
  const saidBy = await one(`select user_id from public.post_comments where id = ${said}`);
  const comments = await one(`select count(*)::int from public.post_comments where post_id = ${made}`);
  if (memberComment && asOther && badWords && saidBy === sid && comments === 1) console.log("ok  admins can comment as a team account; members can't, and never as a real person or past the word filter");
  else fail(`comment as a team account wrong: ${JSON.stringify({ memberComment, asOther, badWords, saidBy, comments })}`);
  if (memberList === 0 && memberPost && same([...adminList].sort(), [...names].sort()) && asReal && review && madeBy === sid) console.log("ok  admins can post as a team account; members can't, and never as a real person or about a named brand");
  else fail(`post as a team account wrong: ${JSON.stringify({ memberList, memberPost, adminList, asReal, review, madeBy })}`);
  await db.exec(remove);
  const after = await totals();

  // The live site: 420Bot accounts with their old names and posts, some with comments from a real person.
  await db.exec(file);
  await db.exec(`delete from public.posts where user_id in (select id from public.profiles where is_demo);
    update public.profiles set username = '420Bot_Mossy' where username = 'SmokinSid'; update public.profiles set username = '420Bot_Ben' where username = 'jake_the_snake';`);
  const ben = await one(`select id from public.profiles where username = '420Bot_Ben'`);
  const old = (who, title, extra = "null, null") => one(`insert into public.posts (user_id, topic_id, title, body, media_kind, media_path) values ('${who}', ${anime}, '${title}', 'old words', ${extra}) returning id`);
  const gone = await old(sid, "Do you name your plants?");
  const talked = await old(ben, "Smoke spot of the week", "'photo', '420bot/smoke-spot.svg'");
  const reworded = await old(sid, "Which meme will never get old?");
  const keptWords = await old(ben, "Sweet or savory?");
  const byJt = await old(sid, "Something JT posted");
  await db.exec(`insert into public.post_comments (post_id, user_id, body) values (${talked}, '${b}', 'By the lake'), (${keptWords}, '${b}', 'Savory'), (${gone}, '${ben}', 'Beatrice. Can anyone beat Beatrice?')`);
  await db.exec(file);
  await db.exec(file);
  const row = async (id) => (await db.query(`select title, body, media_path from public.posts where id = ${id}`)).rows[0];
  const live = { gone: (await row(gone)) === undefined, talked: (await row(talked))?.media_path === null, reworded: (await row(reworded))?.title === "Which meme never gets old?",
    keptWords: (await row(keptWords))?.body === "old words", byJt: (await row(byJt))?.body === "old words", comments: (await one(`select count(*)::int from public.post_comments where post_id in (${talked}, ${keptWords})`)) === 2,
    renamed: (await one(`select username from public.profiles where id = '${sid}'`)) === "SmokinSid", total: (await one(`select count(*)::int from public.posts p join public.profiles u on u.id = p.user_id where u.is_demo`)) === 37 };
  // A real member who already has one of the names stops the whole thing.
  const was = await one(`select username from public.profiles where id = '${b}'`);
  await db.exec(`${remove}; update public.profiles set username = 'Bucky' where id = '${b}'`);
  const taken = await db.exec(file).then(() => "", (e) => e.message);
  await db.exec("rollback").catch(() => {});
  await db.exec(`update public.profiles set username = '${was}' where id = '${b}'`);
  const wrong = Object.keys(live).filter((k) => !live[k]);
  if (same(once, twice) && same(before, after) && same(before, await totals()) && once.posts - before.posts === 35 && perTopic === 1 && once.people - before.people === 6 && once.logs === before.logs && once.friends === before.friends
    && blocked.length === 0 && wrong.length === 0 && taken.includes("Bucky")) console.log("ok  team-posts.sql: 35 posts by 6 team accounts, renames 420Bot, keeps posts people commented on, stops if a name is taken, removed by demo-remove.sql");
  else fail(`team posts wrong: ${JSON.stringify({ before, once, twice, after, perTopic, blocked, wrong, taken })}`);
}

// Site chatbot: limits per person per day and for the whole site per month, and nobody can edit them.
{
  await db.exec("reset role");
  await db.exec(readFileSync(path.join(root, "supabase/migrations/20261227000060_site_ai.sql"), "utf8")); // safe to run twice
  const ask = async () => (await db.query(`select * from public.ai_chat_start()`)).rows[0];
  await db.exec(`update public.ai_settings set chat_per_person_per_day = 2, chat_site_per_month = 3`);
  await as(a);
  const mine = [await ask(), await ask(), await ask()];
  await as(b);
  const theirs = [await ask(), await ask()];
  await expectError(`update public.ai_settings set chat_site_per_month = 999999`, "member raising the chatbot limits");
  await expectError(`delete from public.ai_chat_use`, "member resetting their chatbot questions");
  await db.exec(`reset role; update public.ai_settings set chat_on = false`);
  await as(a);
  const off = await ask();
  await db.exec(`reset role; set role anon`);
  await expectError(`select * from public.ai_chat_start()`, "visitor using the chatbot");
  await db.exec(`reset role; delete from public.ai_chat_use; delete from public.ai_settings; insert into public.ai_settings (id) values (true)`);
  const got = [...mine, ...theirs, off].map((r) => `${r.status}:${r.questions_left}`).join(" ");
  if (got === "ok:1 ok:0 daily_limit:0 ok:1 monthly_limit:0 off:0" && mine[0].model === "claude-opus-5-6") console.log("ok  chatbot limits: per person per day, whole site per month, and an off switch");
  else fail(`chatbot limits wrong: ${got}`);
}

// Invite links: new accounts need one, and the inviter earns 42 Joint Points once the account is confirmed.
{
  await db.exec("reset role; update public.invite_settings set invite_only = true");
  await db.exec(readFileSync(path.join(root, "supabase/migrations/20261230000120_invite_links.sql"), "utf8")); // safe to run twice
  await db.exec(readFileSync(path.join(root, "supabase/migrations/20261230000140_invite_bonus.sql"), "utf8"));
  await db.exec(readFileSync(path.join(root, "supabase/migrations/20261230000140_invite_bonus.sql"), "utf8"));
  await db.exec("grant usage on schema auth to supabase_auth_admin; grant all on auth.users to supabase_auth_admin");
  const id = (n) => `00000000-0000-0000-0000-0000000091${n}`;
  const earned = () => one(`select public.points_earned('${a}')`);
  // What Supabase Auth does when someone signs up with email, and later opens the link in the email.
  const authJoin = (n, name, code, born = "1990-01-01") => `insert into auth.users (id, raw_user_meta_data) values ('${id(n)}',
    '{"username": "${name}", "display_name": "${name}", "birthday": "${born}"${code === null ? "" : `, "invite_code": "${code}"`}}')`;
  await as(a);
  const before = await one(`select code is null and points = 42 and joined = 0 from public.my_invite()`);
  await expectError(`select public.save_my_invite('win at www.spam.com')`, "a web address as the invite name");
  await expectError(`select public.save_my_invite('')`, "an invite with no name");
  await expectError(`select * from public.invite_links`, "reading everyone's invite codes");
  await expectError(`select public.settle_invite('${b}')`, "a member settling an invite themselves");
  await expectError(`select public.use_invite('${a}', 'x')`, "a member using an invite themselves");
  const code = await one(`select public.save_my_invite('  Jordan   Tyler ')`);
  const sameCode = await one(`select public.save_my_invite('Jordan Tyler')`);
  await db.exec("reset role; set role anon");
  await db.exec("select set_config('request.jwt.claim.sub', '', false)");
  const shown = await one(`select inviter_name from public.check_invite('${code.toLowerCase()}')`);
  const wrong = await one(`select needed and inviter_name is null from public.check_invite('NOPE')`);
  await one(`select count(*) from public.visitor_live_rooms()`);
  await one(`select count(*) from public.visitor_upcoming_seshes()`);
  await expectError(`select public.save_my_invite('Visitor')`, "visitor making an invite");
  const roomsShown = await one(`select count(*)::int from public.sesh_rooms`);
  await db.exec("reset role");
  const start = await earned();
  await db.exec("set session authorization supabase_auth_admin");
  await expectError(authJoin("01", "no_invite", null), "sign-up without an invite");
  await expectError(authJoin("01", "bad_invite", "NOPE"), "sign-up with a made-up invite");
  await db.exec(authJoin("01", "invited_one", code));
  await db.exec("set session authorization postgres");
  const waiting = await earned();
  await db.exec("set session authorization supabase_auth_admin");
  await db.exec(`update auth.users set email_confirmed_at = now() where id = '${id("01")}'`);
  await db.exec(`update auth.users set email_confirmed_at = now() where id = '${id("01")}'`);
  await db.exec(`insert into auth.users (id, email_confirmed_at) values ('${id("02")}', now())`); // Google: no profile yet
  await db.exec("set session authorization postgres");
  const joined = await earned();
  const request = await one(`select status::text from public.friendships where requester_id = '${id("01")}' and addressee_id = '${a}'`);
  const notice = await one(`select title from public.user_notices where user_id = '${a}' and kind = 'invite_joined'`);
  await as(id("02"));
  await expectError(`select public.finish_sign_up('Gee', 'google_one', '1990-01-01')`, "Google sign-up without an invite");
  const noProfile = await one(`select count(*)::int from public.profiles where id = '${id("02")}'`);
  const google = await one(`select public.finish_sign_up('Gee', 'google_one', '1990-01-01', '${code}')`);
  const again = await one(`select public.finish_sign_up('Gee', 'google_two', '1990-01-01', '${code}')`);
  await db.exec("reset role");
  const both = await earned();
  // An invited person leaving doesn't take the points back.
  await db.exec(`delete from auth.users where id = '${id("02")}'`);
  const kept = await earned();
  await db.exec(`update public.invite_settings set invite_only = false; set session authorization supabase_auth_admin`);
  await db.exec(authJoin("03", "open_door", null));
  await db.exec("set session authorization postgres; update public.invite_settings set invite_only = true");
  await as(a);
  const mine = (await db.query("select * from public.my_invite()")).rows[0];
  await db.exec(`reset role; delete from auth.users where id in ('${id("01")}', '${id("03")}')`);
  const got = { before, okCode: /^[2-9B-Z]{8}$/.test(code) && code === sameCode, shown, wrong, roomsShown, waiting: waiting - start, joined: joined - start, request, notice, noProfile, google, again, both: both - start, kept: kept - start, count: mine.joined, name: mine.real_name };
  const want = { before: true, okCode: true, shown: "Jordan Tyler", wrong: true, roomsShown: 0, waiting: 0, joined: 42, request: "pending", notice: "invited_one joined with your invite!", noProfile: 0, google: "ok", again: "exists", both: 84, kept: 84, count: 2, name: "Jordan Tyler" };
  if (JSON.stringify(got) === JSON.stringify(want)) console.log("ok  invite links: needed for email and Google sign-ups, 42 points once confirmed, friend request, off switch");
  else fail(`invite links wrong: ${JSON.stringify(got)}`);

  // The tracker: two friends have joined so far. The third pays 80 once, the fourth only the usual 42.
  const tracker = async () => { await as(a); const r = (await db.query("select joined, bonus_points, bonus_friends, bonus_earned from public.my_invite()")).rows[0]; await db.exec("reset role"); return Object.values(r).join(","); };
  const join = async (n) => {
    await db.exec("set session authorization supabase_auth_admin");
    await db.exec(authJoin(n, `friend_${n}`, code));
    await db.exec(`update auth.users set email_confirmed_at = now() where id = '${id(n)}'`);
    await db.exec("set session authorization postgres");
    return earned();
  };
  await as(a);
  await expectError(`select public.pay_invite_bonus('${a}')`, "a member paying themselves the invite bonus");
  await expectError(`insert into public.invite_bonuses (inviter_id, points) values ('${a}', 80)`, "a member adding an invite bonus");
  await db.exec("reset role");
  const two = await tracker();
  const third = (await join("04")) - kept;
  const three = await tracker();
  const body = await one(`select body from public.user_notices where user_id = '${a}' and kind = 'invite_joined' order by id desc limit 1`);
  const fourth = (await join("05")) - kept;
  await db.exec(`delete from auth.users where id in ('${id("04")}', '${id("05")}')`);
  const left = (await earned()) - kept;
  // Someone who already had enough friends when the file runs is paid then, and re-running never pays twice.
  await db.exec("delete from public.invite_bonuses");
  const file = readFileSync(path.join(root, "supabase/migrations/20261230000140_invite_bonus.sql"), "utf8");
  await db.exec(file);
  await db.exec(file);
  const caughtUp = (await earned()) - kept;
  const gotBonus = JSON.stringify({ two, third, three, body: body.includes("42 Joint Points, plus a bonus of 80"), fourth, left, caughtUp });
  if (gotBonus === JSON.stringify({ two: "2,80,3,false", third: 122, three: "3,80,3,true", body: true, fourth: 164, left: 164, caughtUp: 164 })) console.log("ok  invite tracker: 80 bonus points once at the third friend, on top of 42 each");
  else fail(`invite tracker wrong: ${gotBonus}`);
}

// Quick logging: the timed "How do you feel?", and automatic ratings from "Which Do You Like More?".
{
  const file = readFileSync(path.join(root, "supabase/migrations/20261230000150_quick_log.sql"), "utf8");
  await db.exec("reset role");
  await db.exec(file); // safe to run twice
  const shorter = readFileSync(path.join(root, "supabase/migrations/20270102000340_five_minute_check_in.sql"), "utf8");
  await db.exec(shorter);
  await db.exec(shorter); // safe to run twice
  const q1 = "00000000-0000-0000-0000-0000000092a1";
  const q2 = "00000000-0000-0000-0000-0000000092a2";
  await db.exec("update public.invite_settings set invite_only = false");
  await db.exec(signUp(q1, "quick_one", "1990-01-01"));
  await db.exec(signUp(q2, "quick_two", "1990-01-01"));
  await db.exec("update public.invite_settings set invite_only = true");
  const strains = (await db.query("select id from public.strains order by id limit 12")).rows.map((r) => r.id);
  await as(q1);
  let n = 0;
  const add = async (hearts = null) => Number(await one(`insert into public.strain_logs (user_id, strain_id, hearts, rank_score)
    values ('${q1}', ${strains[n++]}, ${hearts}, ${hearts === null ? "null" : 0}) returning id`));
  const minutes = (sql) => one(`select round(extract(epoch from (${sql}) - now()) / 60)::int`);

  const smoke = await add();
  const gummy = await add();
  const waits = [await minutes(`select public.start_check_in(${smoke}, 'smoked')`), await minutes(`select public.start_check_in(${gummy}, 'edible')`)];
  await expectError(`select public.start_check_in(${smoke}, 'injected')`, "an unknown way to log");
  await expectError(`update public.check_ins set ask_at = now()`, "changing a check-in directly");
  const snoozed = await minutes(`select public.snooze_check_in(${gummy})`);
  await db.exec(`reset role; update public.check_ins set started_at = now() - interval '170 minutes' where log_id = ${gummy}`);
  await as(q1);
  const stopped = (await one(`select public.snooze_check_in(${gummy})`)) === null && (await one(`select done_at is not null from public.check_ins where log_id = ${gummy}`));
  await as(q2);
  const hidden = await one("select count(*)::int from public.check_ins");
  await expectError(`select public.start_check_in(${gummy}, 'smoked')`, "a check-in on someone else's entry");
  await expectError(`select public.save_check_in(${gummy}, '{${relax}}')`, "answering someone else's check-in");
  await as(q1);
  await db.exec(`update public.strain_logs set notes = 'kept', smells = array['Pine'] where id = ${smoke}`);
  await db.exec(`select public.save_check_in(${smoke}, '{${relax},${sleepy}}', null, '')`);
  const answered = (await db.query(`select l.hearts, l.notes, l.smells[1] as smell, c.done_at is not null as done,
    (select count(*)::int from public.log_tags t where t.log_id = l.id) as tags
    from public.strain_logs l join public.check_ins c on c.log_id = l.id where l.id = ${smoke}`)).rows[0];
  const gotCheck = JSON.stringify({ waits, snoozed, stopped, hidden, answered });
  if (gotCheck === JSON.stringify({ waits: [5, 30], snoozed: 30, stopped: true, hidden: 0, answered: { hearts: null, notes: "kept", smell: "Pine", done: true, tags: 2 } })) console.log("ok  check-ins: 5 and 30 minutes, \"Not yet\" stops after about 3 hours, private, answers keep the rest of the entry");
  else fail(`check-ins wrong: ${gotCheck}`);

  const auto = (id, above, below, tied) => one(`select public.place_log_auto(${id}, ${above ?? null}, ${below ?? null}, ${tied ?? null})::int`);
  const look = async (id) => { const r = (await db.query(`select hearts, hearts_auto as auto, rank_score as rank from public.strain_logs where id = ${id}`)).rows[0]; return `${r.hearts}${r.auto ? "auto" : ""}`; };
  // Nothing rated yet: the winner gets 4 and the other 3.
  const first = [await auto(smoke, null, gummy), await look(smoke), await look(gummy)].join(" ");
  await db.exec(`delete from public.strain_logs where id in (${smoke}, ${gummy})`);
  const five = await add(5);
  const three = await add(3);
  const mid = await add(), best = await add(), worst = await add(), worst2 = await add(), tie = await add();
  const rated = [await auto(mid, five, three), await auto(best, null, five), await auto(worst, three, null), await auto(worst2, worst, null), await auto(tie, null, null, mid)].join(" ");
  const inOrder = (await db.query(`select id from public.strain_logs where user_id = '${q1}' and id <> ${tie} order by hearts desc, rank_score desc`)).rows.map((r) => Number(r.id)).join(",") === [best, five, mid, three, worst, worst2].join(",");
  await expectError(`select public.place_log_auto(${five}, null, ${three})`, "an automatic rating over one given by hand");
  await as(q2);
  await expectError(`select public.place_log_auto(${tie}, null, ${three})`, "rating someone else's entry");
  await as(q1);
  await db.exec(`update public.strain_logs set hearts = 1 where id = ${mid}`);
  await db.exec(`select public.save_check_in(${worst}, '{}', 2::smallint)`);
  const byHand = [await look(mid), await look(worst)].join(" ");
  await db.exec(`reset role; delete from auth.users where id in ('${q1}', '${q2}')`);
  const gotAuto = JSON.stringify({ first, rated, inOrder, byHand });
  if (gotAuto === JSON.stringify({ first: "4 4auto 3auto", rated: "4 5 2 2 4", inOrder: true, byHand: "1 2" })) console.log("ok  automatic ratings: from the nearest hearts given by hand, in the picked order, and hand ratings win");
  else fail(`automatic ratings wrong: ${gotAuto}`);
}

// Notifications: due ones go out once, only through the timer's password, and "Not yet" lines up the next.
{
  const n1 = "00000000-0000-0000-0000-0000000093a1";
  const n2 = "00000000-0000-0000-0000-0000000093a2";
  await db.exec("reset role");
  // Stand-in for Supabase's pg_net, writing down each call.
  await db.exec(`create schema net; create table net.calls (url text, headers jsonb);
    create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds integer) returns bigint language sql as
    $$ insert into net.calls values (url, headers); select 1::bigint $$`);
  await db.exec(readFileSync(path.join(root, "supabase/migrations/20261230000151_check_in_notifications.sql"), "utf8")); // safe to run twice
  await db.exec("update public.invite_settings set invite_only = false");
  await db.exec(signUp(n1, "notify_one", "1990-01-01"));
  await db.exec(signUp(n2, "notify_two", "1990-01-01"));
  await db.exec("update public.invite_settings set invite_only = true");
  const pass = await one("select secret from public.push_settings");
  const push = (n) => `https://fcm.googleapis.com/fcm/send/${n}`;
  await as(n1);
  const strain = await one("select id from public.strains order by id limit 1");
  const log = await one(`insert into public.strain_logs (user_id, strain_id) values ('${n1}', ${strain}) returning id`);
  await db.exec(`select public.start_check_in(${log}, 'edible')`);
  await db.exec(`select public.save_push('${push("one")}', 'k', 'a'); select public.save_push('${push("two")}', 'k', 'a')`);
  await expectError("select public.save_push('https://evil.example/fcm.googleapis.com/', 'k', 'a')", "a notification address that isn't a browser's");
  await expectError("select * from public.push_settings", "a member reading the notification keys");
  await expectError("select * from public.push_subscriptions", "a member reading notification addresses");
  await expectError(`select * from public.take_due_pushes('${pass}')`, "a member taking notifications");
  await expectError("select public.ping_check_ins()", "a member running the timer");
  await as(n2);
  await db.exec(`select public.remove_push('${push("one")}')`); // someone else's: nothing happens
  const visitor = async (sql) => { await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false); set role anon"); const rows = (await db.query(sql)).rows; await db.exec("reset role"); return rows; };
  const take = async () => (await visitor(`select * from public.take_due_pushes('${pass}')`)).length;
  const ping = () => one("select public.ping_check_ins()");
  await db.exec("reset role; set role anon");
  await expectError("select * from public.take_due_pushes('guess')", "taking notifications with the wrong password");
  await expectError("select * from public.push_keys('guess')", "reading the keys with the wrong password");
  await visitor(`select * from public.push_keys('${pass}', 'pub', 'priv')`);
  const keys = JSON.stringify(await visitor(`select * from public.push_keys('${pass}', 'other', 'other')`));
  const early = [await ping(), await take()];
  const due = (ago) => db.exec(`update public.check_ins set ask_at = now() - interval '${ago}' where log_id = ${log}`);
  await due("1 minute");
  const now = [await ping(), await take(), await ping(), await take()];
  const call = (await db.query("select url, headers->>'Authorization' as auth from net.calls")).rows;
  await as(n1);
  await db.exec(`select public.snooze_check_in(${log})`);
  await db.exec("reset role");
  const snoozed = [await take(), await one(`select sent_at is null from public.check_ins where log_id = ${log}`)];
  await due("3 hours");
  const late = await take();
  await visitor(`select public.drop_pushes('${pass}', array['${push("one")}'])`);
  await due("1 minute");
  const left = await take();
  await due("2 minutes");
  await as(n1);
  await db.exec(`select public.finish_check_in(${log})`);
  await db.exec("reset role");
  const finished = [await ping(), await take()];
  await db.exec(`delete from auth.users where id in ('${n1}', '${n2}')`);
  const got = JSON.stringify({ keys, early, now, call, snoozed, late, left, finished });
  const want = JSON.stringify({ keys: '[{"public_key":"pub","private_key":"priv"}]', early: [false, 0], now: [true, 2, false, 0],
    call: [{ url: "https://www.connectandsesh.com/api/check-ins", auth: `Bearer ${pass}` }], snoozed: [0, true], late: 0, left: 1, finished: [false, 0] });
  if (got === want) console.log("ok  notifications: once each when due, again after \"Not yet\", none once answered, and private");
  else fail(`notifications wrong: ${got}`);
}

// Dougy's Joint Points: 3 to 5 likes a visit by time online, the first comment of the day and every page, inside every limit.
{
  await db.exec("reset role");
  // Safe to run twice, and in one go the way the setup file does it.
  const files = ["20261230000180_dougy_points.sql", "20261230000190_dougy_likes_more.sql", "20270102000320_quiet_buddy_points.sql", "20270102000320_quiet_buddy_points.sql"].map((f) => readFileSync(path.join(root, "supabase/migrations", f), "utf8"));
  await db.exec(files.join("\n"));
  const id = (n) => `00000000-0000-0000-0000-0000000093${n}`;
  const [host, writer, other] = [id("c1"), id("c2"), id("c3")];
  const crowd = [0, 1, 2, 3].map((i) => id(`d${i}`));
  const everyone = [host, writer, other, ...crowd];
  await db.exec("update public.invite_settings set invite_only = false");
  for (const [i, u] of everyone.entries()) await db.exec(signUp(u, `dougy_test_${i}`, "1990-01-01"));
  await db.exec("update public.invite_settings set invite_only = true");
  const strains = (await db.query("select id from public.strains order by id limit 3")).rows.map((r) => r.id); // one each
  const logs = async (who, n) => { const ids = []; for (let i = 0; i < n; i++) ids.push(await one(`insert into public.strain_logs (user_id, strain_id) values ('${who}', ${strains[[host, writer, other].indexOf(who)]}) returning id`)); return ids; };
  const w = await logs(writer, 14);
  const o = await logs(other, 14);
  const topic = await one("select id from public.post_topics order by id limit 1");
  const addPost = (who) => one(`insert into public.posts (user_id, topic_id, title, body) values ('${who}', ${topic}, 'Dougy test post', 'hi') returning id`);
  const post = await addPost(other);
  const hiddenPost = await addPost(other);
  await db.exec(`update public.posts set hidden_at = now() where id = ${hiddenPost}`);
  const points = async (who) => { await db.exec("reset role"); return Number(await one(`select public.points_earned('${who}')`)); };
  const visit = async (who, ls, ps = []) => {
    await as(who);
    const r = (await db.query(`select * from public.buddy_visit('{${ls}}', '{${ps}}')`)).rows[0];
    await db.exec("reset role");
    return r ? `${r.kind}${r.id}` : "-";
  };
  // Lets time pass for one person, in calls a minute apart, and counts the likes.
  const online = async (who, minutes, ls) => {
    let n = 0;
    for (let i = 0; i < minutes; i++) {
      await db.exec(`update public.buddy_visits set seen_at = seen_at - interval '1 minute', next_like_at = next_like_at - interval '1 minute', next_other_at = next_other_at - interval '1 minute' where user_id = '${who}'`);
      if ((await visit(who, ls)) !== "-") n++;
    }
    return n;
  };
  const due = (who) => db.exec(`update public.buddy_visits set next_like_at = now() where user_id = '${who}'`);
  const dueOther = (who) => db.exec(`update public.buddy_visits set next_other_at = now() where user_id = '${who}'`);
  const away = (who) => db.exec(`update public.buddy_visits set seen_at = now() - interval '31 minutes' where user_id = '${who}'`);
  const seen = {};
  // His host likes a terpene and follows a topic; only the writer's first 14 logs have that terpene.
  const terpene = await one("select id from public.terpenes order by id limit 1");
  await db.exec(`insert into public.profile_picks (user_id, kind, terpene_id, rank) select u, 'terpene', ${terpene}, 1 from unnest(array['${[host, ...crowd].join("','")}']::uuid[]) u
    on conflict (user_id, kind, rank) do update set terpene_id = excluded.terpene_id`);
  for (const l of w) await db.exec(`insert into public.log_tags (log_id, kind, terpene_id) values (${l}, 'terpene', ${terpene})`);
  const wasLiked = async (list) => Number(await one(`select count(*) from public.buddy_gifts where log_id = any ('{${list}}')`));
  seen.notAtOnce = await visit(host, w);
  // Nothing of the host's own yet, so his turn waits for the first log.
  await due(host);
  seen.nothingYet = await visit(host, []);
  const mine = await logs(host, 1);
  seen.waited = (await visit(host, [])) === `log${mine[0]}`;
  const wait = Number(await one(`select extract(epoch from next_like_at - now()) from public.buddy_visits where user_id = '${host}'`));
  mine.push(...(await logs(host, 19)));
  await db.exec(`delete from public.buddy_visits where user_id = '${host}'`);
  await visit(host, []);
  // Their own things by time online.
  const own = async (minutes) => { const n = await wasLiked(mine); await online(host, minutes, []); return (await wasLiked(mine)) - n; };
  seen.visit = [await own(30), await own(14), await own(8), await own(37), await own(8), await own(60)];
  // A new visit after half an hour away, up to 10 a day.
  for (let v = 0; v < 4; v++) { await away(host); await visit(host, []); await online(host, 28, []); }
  seen.ownDay = await wasLiked(mine);
  // Other people's things: only what fits, never hidden or from the team, all along.
  await dueOther(host);
  seen.noFit = await visit(host, o, [post, hiddenPost]);
  await as(host);
  await db.exec(`insert into public.topic_follows (user_id, topic_id) values ('${host}', ${topic})`);
  await db.exec("reset role");
  seen.post = (await visit(host, o, [hiddenPost, post])) === `post${post}`;
  await as(host);
  seen.shownPost = await one(`select likes || ' ' || dougy from public.posts_page(null, null, 'new', null, 'all', null, 0, 50) where id = ${post}`);
  // To the person who got it, other members and visitors it's an ordinary like.
  seen.quietPost = [];
  for (const who of [other, writer, null]) {
    await db.exec("reset role");
    if (who) await as(who); else await db.exec("set role anon; select set_config('request.jwt.claims', '{}', false)");
    seen.quietPost.push(await one(`select likes || ' ' || dougy from public.posts_page(null, null, 'new', null, 'all', null, 0, 50) where id = ${post}`));
  }
  await db.exec("reset role");
  seen.others = await online(host, 60, w);
  seen.onlyFits = [await wasLiked(w), await wasLiked(o)];
  await db.exec(`update public.profiles set is_demo = true where id = '${other}'`);
  const teamPost = await addPost(other);
  await dueOther(host);
  seen.team = await visit(host, [], [teamPost]);
  await db.exec(`update public.profiles set is_demo = false where id = '${other}'`);
  // One writer gets at most 10 a day from everyone else, however many people he's with.
  for (const who of crowd) { await visit(who, []); await online(who, 28, w); }
  seen.perWriter = await wasLiked(w);
  const liked = await one(`select log_id from public.buddy_gifts where to_user = '${writer}' and with_user = '${host}' limit 1`);
  await as(host);
  seen.shownLog = await one(`select joint_points || ' ' || dougy from public.log_cards where log_id = ${liked}`);
  seen.quietLog = [];
  for (const who of [writer, other]) {
    await as(who);
    seen.quietLog.push(await one(`select joint_points || ' ' || dougy from public.log_cards where log_id = ${liked}`), Number(await one(`select count(*) from public.buddy_gifts where log_id = ${liked}`)));
  }
  await as(host);
  await expectError(`select public.buddy_match('${writer}', 'log', ${liked})`, "asking what fits someone else");
  await db.exec("reset role");
  seen.wait = wait >= 60 && wait <= 4.5 * 60 * 1.6;
  // The first comment of the day.
  const before = await points(host);
  await as(host);
  const c1 = await one(`select public.add_post_comment(${post}, 'Loved this')`);
  const c2 = await one(`select public.add_post_comment(${post}, 'Me again')`);
  seen.comments = [(await db.query(`select comment_id from public.buddy_gifts where comment_id in (${c1}, ${c2})`)).rows.map((r) => Number(r.comment_id) === Number(c1)), (await points(host)) - before];
  await as(host);
  await db.exec(`select public.delete_post_comment(${c1}); select public.add_post_comment(${post}, 'Third one')`);
  seen.commentAgain = (await points(host)) - before;
  // Every page, once a day.
  const pages = async () => { await as(host); const r = (await db.query("select * from public.buddy_every_page()")).rows; await db.exec("reset role"); return r.length; };
  seen.pages = [await pages(), await pages(), (await points(host)) - before];
  await db.exec("update public.buddy_gifts set created_at = created_at - interval '25 hours'");
  seen.pagesNextDay = await pages();
  // A surprise: about one day in three, once, and only after an account's first day.
  await db.exec(`update public.profiles set created_at = now() - interval '9 days' where id = '${host}'; update public.buddy_settings set surprise_every_days = 1`);
  const surprise = async (who) => { await as(who); const n = Number(await one("select public.buddy_surprise()")); await db.exec("reset role"); return n; };
  seen.surprise = [await surprise(host), await surprise(host), await surprise(writer)];
  await as(writer);
  seen.privateSurprise = Number(await one("select count(*) from public.buddy_gifts where num_nonnulls(log_id, post_id, comment_id) = 0"));
  await expectError("select with_user from public.buddy_gifts", "seeing whose Dougy left a Joint Point");
  await expectError(`insert into public.buddy_gifts (to_user, points) values ('${writer}', 500)`, "giving yourself points from Dougy");
  await expectError("select * from public.buddy_settings", "a member reading Dougy's limits");
  await expectError("select * from public.buddy_visits", "a member reading how long people were online");
  await db.exec("reset role; update public.buddy_settings set surprise_every_days = 3, gives_points = false");
  await due(crowd[0]);
  seen.off = await visit(crowd[0], w);
  await db.exec("update public.buddy_settings set gives_points = true; set role anon");
  await expectError("select * from public.buddy_visit('{}', '{}')", "a visitor using Dougy");
  await db.exec("reset role");
  await db.exec(`delete from auth.users where id in (${everyone.map((u) => `'${u}'`).join()})`);
  const got = JSON.stringify(seen);
  const want = JSON.stringify({ notAtOnce: "-", nothingYet: "-", waited: true, visit: [3, 0, 1, 0, 1, 0], ownDay: 10, noFit: "-", post: true, shownPost: "1 true", quietPost: ["1 false", "1 false", "1 false"],
    others: 10, onlyFits: [10, 0], team: "-", perWriter: 10, shownLog: "1 true", quietLog: ["1 false", 0, "1 false", 0], wait: true, comments: [[true], 1], commentAgain: 1, pages: [1, 0, 2],
    pagesNextDay: 1, surprise: [2, 0, 0], privateSurprise: 0, off: "-" });
  if (got === want) console.log("ok  Dougy's Joint Points: 3 to 5 of their own a visit, others' that fit, first comment of the day, every page, inside every limit, and ordinary to everyone but the member he's with");
  else fail(`Dougy's Joint Points wrong: ${got}`);
}

// Dougy's and Sheila's pictures: 420 points, nobody can wear one without buying it, and a changed price survives running the file again.
for (const [name, sql] of [["Dougy", "20261230000200_dougy_picture.sql"], ["Sheila", "20261230000270_sheila_picture.sql"]]) {
  const u = "00000000-0000-0000-0000-0000000093e1";
  const file = readFileSync(path.join(root, "supabase/migrations", sql), "utf8");
  await db.exec("reset role; update public.invite_settings set invite_only = false");
  await db.exec(signUp(u, "dougy_fan", "1990-01-01"));
  await db.exec("update public.invite_settings set invite_only = true");
  const item = (await db.query(`select id, price, avatar_id from public.shop_items where kind = 'avatar' and name = '${name}'`)).rows[0];
  const gift = (n) => db.exec(`reset role; insert into public.buddy_gifts (to_user, points) values ('${u}', ${n})`);
  const buy = async () => { await as(u); return one(`select public.buy_shop_item(${item.id}::smallint)`); };
  await gift(419);
  const got = [item.price, await buy()];
  await expectError(`update public.profiles set avatar_id = ${item.avatar_id} where id = '${u}'`, "wearing a buddy's picture without buying it");
  await gift(1);
  got.push(await buy(), await one("select balance from public.my_points()"));
  await db.exec(`update public.profiles set avatar_id = ${item.avatar_id} where id = '${u}'`);
  await db.exec(`reset role; update public.shop_items set price = 300 where id = ${item.id}`);
  await db.exec(file);
  got.push(await one(`select avatar_id = ${item.avatar_id} from public.profiles where id = '${u}'`), await one(`select price from public.shop_items where id = ${item.id}`));
  await db.exec(`update public.shop_items set price = 420 where id = ${item.id}; delete from auth.users where id = '${u}'`);
  if (JSON.stringify(got) === JSON.stringify([420, "short", "bought", 0, true, 300])) console.log(`ok  ${name}'s picture costs 420 points and has to be bought to be worn`);
  else fail(`${name}'s picture wrong: ${JSON.stringify(got)}`);
}

// Sheila as a buddy: 420 points, only her owners can have her on their page, and anyone can go back to Dougy.
{
  const u = "00000000-0000-0000-0000-0000000093e2";
  const file = readFileSync(path.join(root, "supabase/migrations/20261230000280_sheila_buddy.sql"), "utf8");
  await db.exec("reset role; update public.invite_settings set invite_only = false");
  await db.exec(signUp(u, "sheila_fan", "1990-01-01"));
  await db.exec("update public.invite_settings set invite_only = true");
  const item = (await db.query("select id, price, buddy_id from public.shop_items where kind = 'buddy' and name = 'Sheila'")).rows[0];
  const set = async (b) => { await as(u); return one(`select public.set_buddy(${b}::smallint)`); };
  const mine = () => one(`select buddy_id from public.profiles where id = '${u}'`);
  await db.exec(`reset role; insert into public.buddy_gifts (to_user, points) values ('${u}', 420)`);
  const got = [item.price, await set(item.buddy_id), await set(9999), await mine()];
  got.push(await one(`select public.buy_shop_item(${item.id}::smallint)`), await set(item.buddy_id), (await mine()) === item.buddy_id);
  await db.exec(`reset role; update public.shop_items set price = 300 where id = ${item.id}`);
  await db.exec(file);
  got.push(await one(`select price from public.shop_items where id = ${item.id}`), await set(null), await mine());
  await db.exec(`reset role; update public.shop_items set price = 420 where id = ${item.id}; delete from auth.users where id = '${u}'`);
  if (JSON.stringify(got) === JSON.stringify([420, "locked", "locked", null, "bought", "ok", true, 300, "ok", null])) console.log("ok  Sheila the buddy costs 420 points, and only her owners can put her on their page");
  else fail(`Sheila the buddy wrong: ${JSON.stringify(got)}`);
}

// Indica Mountain: 420 points for everyone. The first file kept him to the oldest admin; the one that opens him up works
// with or without it, in any order.
{
  const [u, other] = ["e3", "e5"].map((n) => `00000000-0000-0000-0000-0000000093${n}`);
  const read = (f) => readFileSync(path.join(root, f), "utf8");
  const [before, open, seed] = [read("supabase/migrations/20270102000310_mountain_buddy.sql"), read("supabase/migrations/20270102000330_mountain_for_everyone.sql"), read("supabase/seed.sql")];
  await db.exec("reset role; update public.invite_settings set invite_only = false; update public.profiles set role = 'member' where role = 'admin'");
  await db.exec(signUp(u, "site_owner", "1990-01-01"));
  await db.exec(signUp(other, "some_member", "1990-01-01"));
  await db.exec(`update public.invite_settings set invite_only = true; update public.profiles set role = 'admin' where id = '${u}'`);
  const wipe = `reset role; delete from public.point_purchases where item_id in (select id from public.shop_items where name = 'Indica Mountain'); delete from public.shop_items where name = 'Indica Mountain';
    update public.profiles set buddy_id = null; delete from public.buddies where name = 'Indica Mountain'`;
  const sees = async (id) => { await as(id); return one("select count(*)::int from public.shop_items where name = 'Indica Mountain'"); };
  const got = [];
  for (const sql of [wipe, before, seed]) await db.exec(sql);
  got.push(await sees(u), await sees(other));
  for (const sql of [wipe, open]) await db.exec(sql);
  got.push(await sees(other));
  for (const sql of ["reset role", before, open, before]) await db.exec(sql);
  const m = (await db.query("select id, buddy_id, price from public.shop_items where kind = 'buddy' and name = 'Indica Mountain'")).rows[0];
  await db.exec(`insert into public.buddy_gifts (to_user, points) values ('${other}', 420)`);
  got.push(await sees(other), m.price, await one(`select public.set_buddy(${m.buddy_id}::smallint)`), await one(`select public.buy_shop_item(${m.id}::smallint)`), await one(`select public.set_buddy(${m.buddy_id}::smallint)`));
  await db.exec(`reset role; delete from auth.users where id in ('${u}', '${other}')`);
  if (JSON.stringify(got) === JSON.stringify([1, 0, 1, 1, 420, "locked", "bought", "ok"])) console.log("ok  Indica Mountain costs 420 points, and only his owners can put him on their page");
  else fail(`Indica Mountain wrong: ${JSON.stringify(got)}`);
}

// "In my jar": one jar per strain, one check-in a day, 1 point a day for either answer, and only the owner sees it.
// The question of the day is posted once, by a team account, and only when there is one.
{
  const [u, v, team] = ["f1", "f2", "f3"].map((n) => `00000000-0000-0000-0000-0000000093${n}`);
  // Checks above re-run older points files, so this one goes last again.
  await db.exec("reset role; update public.invite_settings set invite_only = false");
  await db.exec(readFileSync(path.join(root, "supabase/migrations/20270102000360_in_my_jar.sql"), "utf8"));
  for (const [id, name] of [[u, "jar_owner"], [v, "jar_other"]]) await db.exec(signUp(id, name, "1990-01-01"));
  const s = await one("select min(id)::int from public.strains");
  const log = await one(`insert into public.strain_logs (user_id, strain_id) values ('${u}', ${s}) returning id::int`);
  await as(u);
  const day = "(now() at time zone 'utc')::date";
  const points = async () => { await db.exec("reset role"); const n = await one(`select public.points_earned('${u}')`); await as(u); return n; };
  const got = [await points()];
  await db.exec(`select public.start_check_in(${log}, 'edible')`);
  got.push(await one("select count(*)::int from public.jars"));
  await db.exec(`reset role; delete from public.check_ins where log_id = ${log}`);
  await as(u);
  await db.exec(`select public.start_check_in(${log}, 'smoked')`);
  const jar = await one("select min(id)::int from public.jars");
  got.push((await one(`select public.open_jar(${log})::int`)) === jar);
  await db.exec(`select public.jar_check_in(null, ${day}, 9)`);
  got.push(await points());
  await db.exec(`select public.jar_check_in(${jar}, ${day}, 21, '{1,2}')`);
  await db.exec(`select public.jar_check_in(${jar}, ${day}, 22, '{2}')`);
  got.push(await points(), await one("select string_agg(hour || ':' || effect_ids::text, ',') from public.jar_check_ins"));
  await expectError(`select public.jar_check_in(${jar}, ${day} + 5, 9, '{1}')`, "a check-in on a made-up day");
  await expectError(`select public.jar_check_in(${jar}, ${day}, 9, '{}')`, "a jar check-in with no feeling");
  await expectError(`insert into public.daily_check_ins values ('${u}', current_date - 1)`, "giving yourself daily points");
  await as(v);
  got.push(await one("select count(*)::int from public.jars"), await one("select count(*)::int from public.jar_check_ins"));
  await expectError(`select public.jar_check_in(${jar}, ${day}, 9, '{1}')`, "checking in to someone else's jar");
  await expectError(`select public.close_jar(${jar})`, "emptying someone else's jar");
  got.push((await db.query("select * from public.today_question()")).rows.length);
  await db.exec("reset role");
  await db.exec(signUp(team, "tratra", "1990-01-01"));
  await db.exec(`update public.profiles set is_demo = true where id = '${team}'`);
  await as(v);
  const q = (await db.query("select * from public.today_question()")).rows[0];
  await db.exec(`select public.add_post_comment(${q.post_id}, 'The Princess Bride')`);
  const again = (await db.query("select * from public.today_question()")).rows[0];
  got.push(again.post_id === q.post_id, again.answers, again.answered, again.latest[0]?.body);
  await as(u);
  await db.exec(`select public.close_jar(${jar}); select public.rate_jar(${jar}, 'yes')`);
  await expectError(`select public.jar_check_in(${jar}, ${day}, 9, '{1}')`, "checking in to an empty jar");
  got.push(await points());
  await db.exec(`reset role; delete from public.strain_logs where id = ${log}`);
  await as(u);
  got.push(await one("select count(*)::int from public.jars"), await points());
  await db.exec(`reset role; update public.daily_questions set asked_on = null; delete from auth.users where id in ('${u}', '${v}', '${team}')`);
  await db.exec(readFileSync(path.join(root, "supabase/migrations/20270102000360_in_my_jar.sql"), "utf8"));
  if ((await one("select count(*)::int from public.daily_questions")) !== 60) fail("running the jar file twice should keep 60 questions");
  const want = [1, 0, true, 2, 2, "21:{2}", 0, 0, 0, true, 1, true, "The Princess Bride", 2, 0, 1];
  if (JSON.stringify(got) === JSON.stringify(want)) console.log("ok  jars are private, pay 1 point a day either way, and the daily question is posted once");
  else fail(`In my jar wrong: ${JSON.stringify(got)}`);
}

await db.close();
if (process.exitCode) console.error("Database check failed.");
else console.log("Database check passed.");
