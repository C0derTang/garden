begin;
create extension if not exists pgtap with schema extensions;
set local search_path = extensions, public, pg_catalog;
select no_plan();
-- Ignore whatever is in this local database. The rollback at the end restores it.
delete from journal.entries; delete from journal.plants; delete from journal.gardens;

insert into auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data) values
  ('aaaaaaaa-0000-4000-8000-000000000001','authenticated','authenticated','ana@example.test',now(),'{"provider":"email"}'),
  ('bbbbbbbb-0000-4000-8000-000000000002','authenticated','authenticated','ben@example.test',now(),'{"provider":"email"}');
insert into journal.gardens(user_id, time_zone) values
  ('aaaaaaaa-0000-4000-8000-000000000001','America/New_York'), ('bbbbbbbb-0000-4000-8000-000000000002','Asia/Tokyo');

create function pg_temp.act(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true), set_config('role', 'authenticated', true);
$$;
create function pg_temp.w(p_now timestamptz, p_type text, p_payload jsonb, p_intention text default null) returns jsonb language sql as $$
  select journal.write_entry_at('aaaaaaaa-0000-4000-8000-000000000001', p_now, gen_random_uuid(), p_type, p_payload, p_intention);
$$;

-- Clock: local days, 4 a.m. boundary, daylight saving, zones.
select is((select garden_day from journal.clock_at('2026-06-10 07:59Z','America/New_York')), '2026-06-09'::date, 'before 4 a.m. is still yesterday');
select is((select garden_day from journal.clock_at('2026-06-10 08:00Z','America/New_York')), '2026-06-10'::date, '4 a.m. starts the day');
select is((select next_rollover_at from journal.clock_at('2026-03-07 20:00Z','America/New_York')), '2026-03-08 08:00Z'::timestamptz, 'spring forward keeps 4 a.m. local');
select is((select garden_day from journal.clock_at('2026-06-10 07:59Z','Asia/Tokyo')), '2026-06-10'::date, 'each zone has its own day');
select is((select moonflower_open from journal.clock_at('2026-06-10 02:00Z','America/New_York')), true, 'open at 10 p.m. local');
select is((select moonflower_open from journal.clock_at('2026-06-10 08:00Z','America/New_York')), false, 'closed at 4 a.m. local');
select ok(journal.valid_zone('America/Argentina/Buenos_Aires') and journal.valid_zone('UTC') and not journal.valid_zone('Mars/Base') and not journal.valid_zone('x; drop'), 'zones are checked');

-- Growth.
select is(pg_temp.w('2026-06-01 15:00Z','rose','{"text":" one "}') #>> '{entry,payload,text}', 'one', 'entries are trimmed');
select is(pg_temp.w('2026-06-01 16:00Z','rose','{"text":"again"}') ->> 'grew', 'false', 'a second entry the same day is kept without growth');
select is((select growth from journal.plants where type_key='rose')::int, 1, 'one growth a day');
select is((select count(*) from journal.entries where type_key='rose')::int, 2, 'both entries are kept');
do $$ begin perform pg_temp.w(timestamptz '2026-06-01 15:00Z' + n * interval '1 day','rose','{"text":"x"}') from generate_series(1,3) n; end $$;
select is(pg_temp.w('2026-06-09 15:00Z','rose','{"text":"five"}') ->> 'bloomed', 'true', 'blooms on the fifth day, gaps and all');
select is((pg_temp.w('2026-06-09 16:00Z','rose','{"text":"next"}') #>> '{plant,growth}'), '1', 'the next entry plants a new flower');
select is((select count(*) from journal.plants where type_key='rose')::int, 2, 'the bloom stays');
select throws_ok($$select pg_temp.w('2026-06-01 15:00Z','moonflower','{"text":"x"}')$$, '22023', null, 'moonflower is closed by day');
select lives_ok($$select pg_temp.w('2026-06-02 03:00Z','moonflower','{"text":"x"}')$$, 'moonflower opens at night');
select throws_ok($$select pg_temp.w('2026-06-01 15:00Z','dandelion','{"text":"x"}')$$, '22023', null, 'a dandelion needs an intention');
select lives_ok($$select pg_temp.w('2026-06-01 15:00Z','dandelion','{"text":"x"}','Run a 10k')$$, 'a dandelion takes one');
do $$ begin perform pg_temp.w('2026-06-01 15:00Z','peony','{"text":"x"}') from generate_series(1,3); end $$;
select is(pg_temp.w('2026-06-01 15:00Z','peony','{"text":"x"}') ->> 'bloomed', 'true', 'peony grows with each step');
select is((select array_agg((payload->>'step')::int order by (payload->>'step')::int) from journal.entries where type_key='peony'), '{1,2,3,4}', 'steps are numbered');

-- Payloads.
select throws_ok($$select pg_temp.w(now(),'rose','{"text":"  "}')$$, '22023', null, 'blank text refused');
select throws_ok($$select pg_temp.w(now(),'rose','{"text":"a","extra":"b"}')$$, '22023', null, 'unknown fields refused');
select throws_ok($$select pg_temp.w(now(),'rose','{"text":5}')$$, '22023', null, 'non-strings refused');
select throws_ok($$select pg_temp.w(now(),'rose','{}')$$, '22023', null, 'missing text refused');
select throws_ok($$select pg_temp.w(now(),'tulip','{"title":"a","artist":"b","url":"javascript:alert(1)"}')$$, '22023', null, 'unsafe links refused');
select throws_ok($$select pg_temp.w(now(),'hydrangea','{"mood":"other"}')$$, '22023', null, 'other needs a note');
select throws_ok($$select pg_temp.w(now(),'hydrangea','{"mood":"calm","mood2":"calm"}')$$, '22023', null, 'moods must differ');
select lives_ok($$select pg_temp.w(now(),'hydrangea','{"mood":"calm","mood2":"low","note":"ok"}')$$, 'two moods and a note');
select lives_ok($$select pg_temp.w(now(),'cactus','{}')$$, 'cactus needs nothing');
select throws_ok($$select pg_temp.w(now(),'sunflower','{"path":"aaaaaaaa-0000-4000-8000-000000000001/x.jpg"}')$$, '22023', null, 'a photo must be uploaded');
insert into storage.objects(bucket_id, name, metadata) values
  ('journal-media','bbbbbbbb-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000001.jpg','{"mimetype":"image/jpeg"}'),
  ('journal-media','aaaaaaaa-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000001.jpg','{"mimetype":"image/jpeg"}');
select throws_ok($$select pg_temp.w(now(),'sunflower','{"path":"bbbbbbbb-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000001.jpg"}')$$, '22023', null, 'another person’s file refused');
select throws_ok($$select pg_temp.w(now(),'bluebell','{"path":"aaaaaaaa-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000001.jpg"}')$$, '22023', null, 'a photo is not a voice memo');
select lives_ok($$select pg_temp.w(now(),'sunflower','{"path":"aaaaaaaa-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000001.jpg","text":"sky"}')$$, 'own photo accepted');

-- Public API as Ana.
select pg_temp.act('aaaaaaaa-0000-4000-8000-000000000001');
select lives_ok($$select journal.write_entry('00000000-0000-4000-8000-00000000000a','snapdragon','{"text":"first"}')$$, 'writes through the API');
select lives_ok($$select journal.write_entry('00000000-0000-4000-8000-00000000000a','snapdragon','{"text":"first"}')$$, 'a retry succeeds');
select is((select count(*) from journal.entries where type_key='snapdragon')::int, 1, 'a retry does not duplicate');
select is((journal.update_entry((select id from journal.entries where type_key='snapdragon'),'{"text":"edited"}')).payload ->> 'text', 'edited', 'edits own entry');
select is((journal.update_entry((select id from journal.entries where type_key='peony' and payload->>'step'='2'),'{"text":"new","step":9}')).payload ->> 'step', '2', 'a step cannot be changed');
select is((journal.update_entry((select id from journal.entries where type_key='sunflower'),'{"text":"sea","path":"x"}')).payload ->> 'path', 'aaaaaaaa-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000001.jpg', 'a file cannot be swapped');
select is(journal.delete_entry((select id from journal.entries where type_key='snapdragon')), null, 'deletes own entry');
select is((select growth from journal.plants where type_key='snapdragon')::int, 1, 'growth is never taken back');
select throws_ok($$insert into journal.entries select * from journal.entries$$, '42501', null, 'no direct writes');
select throws_ok($$update journal.plants set growth = 99$$, '42501', null, 'no direct updates');
select throws_ok($$select pg_temp.w(now(),'cactus','{}')$$, '42501', null, 'the internal writer is not callable');
select throws_ok($$select journal.fulfill_dandelion((select id from journal.plants where type_key='dandelion'))$$, '22023', null, 'a growing wish cannot be fulfilled');
select is(jsonb_array_length(journal.garden_state() -> 'plants'), (select count(*)::int from journal.plants), 'state lists own plants');
select ok((journal.garden_state() ->> 'current_streak')::int >= 1, 'writing today starts a streak');

-- Isolation as Ben.
reset role; select pg_temp.act('bbbbbbbb-0000-4000-8000-000000000002');
select is((select count(*) from journal.entries)::int + (select count(*) from journal.plants)::int, 0, 'Ben sees none of Ana’s rows');
select is((select count(*) from journal.gardens)::int, 1, 'Ben sees only his garden');
select is((select count(*) from storage.objects where bucket_id='journal-media')::int, 1, 'Ben sees only his files');
select is((journal.garden_state() ->> 'entry_count'), '0', 'state is his own');
reset role;
select set_config('test.entry', (select id::text from journal.entries where type_key='cactus'), true);
select pg_temp.act('bbbbbbbb-0000-4000-8000-000000000002');
select throws_ok($$select journal.update_entry(current_setting('test.entry')::uuid,'{}')$$, '22023', null, 'Ben cannot edit Ana’s entry');
select is(journal.delete_entry(current_setting('test.entry')::uuid), null, 'nor delete it');
select ok(not journal.may_upload('aaaaaaaa-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000009.jpg'), 'nor upload into her folder');
select ok(journal.may_upload('bbbbbbbb-0000-4000-8000-000000000002/00000000-0000-4000-8000-000000000009.jpg'), 'but may into his');
select ok(not journal.may_upload('bbbbbbbb-0000-4000-8000-000000000002/../x.jpg'), 'odd names refused');
select throws_ok('select * from private.garden_members', '42501', null, 'the other application stays closed');
reset role;
select ok(exists (select 1 from journal.entries where id = current_setting('test.entry')::uuid), 'Ana’s entry is still there');

-- Sharing.
select pg_temp.act('aaaaaaaa-0000-4000-8000-000000000001');
select set_config('test.token', journal.set_sharing(true)::text, true);
select is(journal.set_sharing(true)::text, current_setting('test.token'), 'sharing again keeps the link');
reset role; select set_config('request.jwt.claims','{"role":"anon"}',true); set local role anon;
select is((select array_agg(k order by k) from jsonb_object_keys(journal.shared_garden(current_setting('test.token')::uuid)) k), '{name,plants}', 'a visitor sees a name and plants');
select is((select array_agg(distinct k order by k) from jsonb_array_elements(journal.shared_garden(current_setting('test.token')::uuid)->'plants') p, jsonb_object_keys(p) k), '{bloomed,growth,seed,type_key}', 'and only how plants look');
select is(journal.shared_garden(gen_random_uuid()), null, 'a wrong link shows nothing');
select throws_ok('select * from journal.gardens', '42501', null, 'visitors cannot read tables');
select throws_ok('select journal.garden_state()', '42501', null, 'nor call anything else');
reset role;
select is((select array_agg(p.proname::text) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='journal' and has_function_privilege('anon', p.oid, 'execute')), '{shared_garden}', 'one anonymous function');
select pg_temp.act('aaaaaaaa-0000-4000-8000-000000000001');
select is(journal.set_sharing(false), null, 'sharing turns off');
select is(journal.shared_garden(current_setting('test.token')::uuid), null, 'the old link stops working');
select isnt(journal.set_sharing(true)::text, current_setting('test.token'), 'and never comes back');
reset role;

-- Signup hook. Reserved addresses keep the other application's rules.
insert into private.garden_members values (1, 'reserved@example.test', null);
select ok(has_function_privilege('supabase_auth_admin', 'journal.before_user_created(jsonb)', 'execute'), 'Auth may call the hook');
create function pg_temp.hook(p_email text, p_provider text, p_anon boolean default false) returns text language sql as $$
  select journal.before_user_created(jsonb_build_object('user', jsonb_build_object('email', p_email, 'is_anonymous', p_anon,
    'app_metadata', jsonb_build_object('provider', p_provider, 'providers', jsonb_build_array(p_provider))))) #>> '{error,http_code}';
$$;
select is(pg_temp.hook('new@example.test','email'), null, 'anyone may join by email');
select is(pg_temp.hook('new@example.test','google'), null, 'or Google');
select is(pg_temp.hook('new@example.test','github'), '403', 'not by other providers');
select is(pg_temp.hook('new@example.test','email',true), '403', 'not anonymously');
select is(pg_temp.hook(null,'email'), '403', 'not without an address');
select is(pg_temp.hook(' Reserved@Example.test ','email'), '403', 'a reserved address cannot be claimed by email');
select is(pg_temp.hook('reserved@example.test','google'), null, 'its own rules still admit it');
reset role;

-- Deleting an account.
update private.garden_members set user_id = 'aaaaaaaa-0000-4000-8000-000000000001', allowed_email = 'ana@example.test';
select pg_temp.act('aaaaaaaa-0000-4000-8000-000000000001');
select throws_ok('select journal.delete_account()', '22023', 'Remove uploaded files first', 'files go first');
reset role; set local storage.allow_delete_query = 'true'; delete from storage.objects where bucket_id = 'journal-media';
select pg_temp.act('aaaaaaaa-0000-4000-8000-000000000001');
select is(journal.delete_account(), 'journal', 'a reserved login loses only its journal');
reset role; select pg_temp.act('bbbbbbbb-0000-4000-8000-000000000002');
select is(journal.delete_account(), 'account', 'anyone else is removed');
reset role;
select is((select count(*) from journal.gardens)::int, 0, 'both journals are gone');
select is((select array_agg(email::text) from auth.users where email in ('ana@example.test','ben@example.test')), '{ana@example.test}', 'the reserved login remains');

select * from finish();
rollback;
