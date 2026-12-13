-- Growth journal. Everything lives in the journal schema plus one Storage
-- bucket, because the hosted database is shared with another application.
-- Clients may only read their own rows. Every write is a security-definer
-- function that takes the caller from auth.uid(), never from an argument.

create table journal.flower_types (
  type_key text primary key,
  growth_target smallint not null check (growth_target > 0)
);
insert into journal.flower_types values
  ('rose',5),('marigold',5),('snapdragon',5),('moonflower',5),('daisy',7),
  ('hydrangea',7),('sunflower',7),('bluebell',7),('tulip',7),('cactus',10),
  ('forget-me-not',10),('dandelion',5),('peony',4);

create table journal.gardens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null default 'My garden' check (char_length(name) between 1 and 60),
  time_zone text not null default 'UTC',
  share_token uuid unique,
  created_at timestamptz not null default now()
);

create table journal.plants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references journal.gardens(user_id) on delete cascade,
  type_key text not null references journal.flower_types(type_key),
  position integer not null check (position > 0),
  -- Within JavaScript's safe integers, so JSON never rounds it.
  seed bigint not null check (seed between 0 and 9007199254740991),
  growth smallint not null default 0 check (growth >= 0),
  last_grown_day date,
  planted_at timestamptz not null,
  bloomed_at timestamptz,
  intention text check (char_length(intention) between 1 and 500),
  fulfilled_at timestamptz,
  unique (user_id, position),
  unique (id, user_id),
  check ((type_key = 'dandelion') = (intention is not null)),
  check (fulfilled_at is null or (type_key = 'dandelion' and bloomed_at is not null))
);
create unique index one_growing_plant_per_type on journal.plants(user_id, type_key) where bloomed_at is null;

create table journal.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references journal.gardens(user_id) on delete cascade,
  plant_id uuid not null,
  type_key text not null references journal.flower_types(type_key),
  request_id uuid not null,
  entry_day date not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  foreign key (plant_id, user_id) references journal.plants(id, user_id) on delete cascade,
  unique (user_id, request_id)
);
create index entries_by_time on journal.entries(user_id, created_at desc, id desc);
create index entries_by_plant on journal.entries(plant_id, created_at desc);

alter table journal.flower_types enable row level security;
alter table journal.gardens enable row level security;
alter table journal.plants enable row level security;
alter table journal.entries enable row level security;
revoke all on all tables in schema journal from public, anon, authenticated;
grant usage on schema journal to anon, authenticated, supabase_auth_admin;
grant select on journal.gardens, journal.plants, journal.entries to authenticated;
create policy own_garden on journal.gardens for select to authenticated using (user_id = (select auth.uid()));
create policy own_plants on journal.plants for select to authenticated using (user_id = (select auth.uid()));
create policy own_entries on journal.entries for select to authenticated using (user_id = (select auth.uid()));

-- A garden day runs from 4 a.m. to 4 a.m. in the owner's time zone. The next
-- boundary is converted separately because such a day can last 23 or 25 hours.
create function journal.clock_at(p_now timestamptz, p_zone text,
  out garden_day date, out next_rollover_at timestamptz, out moonflower_open boolean)
language sql stable set search_path = pg_catalog as $$
  select d, timezone(p_zone, (d + 1) + time '04:00'), t >= time '22:00' or t < time '04:00'
  from (select (timezone(p_zone, p_now) - interval '4 hours')::date as d,
               timezone(p_zone, p_now)::time as t) local;
$$;

create function journal.valid_zone(p_zone text) returns boolean
language plpgsql stable set search_path = pg_catalog as $$
begin
  if p_zone is null or p_zone !~ '^[A-Za-z][A-Za-z0-9_+-]*(/[A-Za-z0-9_+-]+){0,2}$' or length(p_zone) > 64 then return false; end if;
  perform timezone(p_zone, now());
  return true;
exception when invalid_parameter_value then return false;
end $$;

create function journal.clean(p text) returns text
language sql immutable set search_path = pg_catalog as $$
  select regexp_replace(p, '^[[:space:]]+|[[:space:]]+$', '', 'g');
$$;

create function journal.require_user() returns uuid
language plpgsql stable set search_path = pg_catalog as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception using errcode = '42501', message = 'Sign in to continue';
  end if;
  return auth.uid();
end $$;

-- Returns the payload to store: only known fields, trimmed and bounded.
create function journal.validate_payload(p_type text, p_payload jsonb) returns jsonb
language plpgsql immutable set search_path = pg_catalog as $$
declare v_required text[]; v_optional text[] := '{}'; v_key text; v_value text; v_limit integer; v_result jsonb := '{}';
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or octet_length(p_payload::text) > 60000 then
    raise exception using errcode = '22023', message = 'Invalid entry';
  end if;
  case p_type
    when 'cactus' then v_required := '{}';
    when 'tulip' then v_required := '{title,artist,url}'; v_optional := '{text}';
    when 'hydrangea' then v_required := '{mood}'; v_optional := '{mood2,note}';
    when 'daisy' then v_required := '{question,text}';
    when 'sunflower', 'bluebell' then v_required := '{path}'; v_optional := '{text}';
    else v_required := '{text}';
  end case;
  for v_key in select jsonb_object_keys(p_payload) loop
    if not v_key = any (v_required || v_optional) then
      raise exception using errcode = '22023', message = 'Invalid entry';
    end if;
  end loop;
  foreach v_key in array v_required || v_optional loop
    if jsonb_typeof(p_payload -> v_key) is distinct from 'string' and p_payload ? v_key then
      raise exception using errcode = '22023', message = 'Invalid entry';
    end if;
    v_value := journal.clean(p_payload ->> v_key);
    if coalesce(v_value, '') = '' then
      if v_key = any (v_required) then raise exception using errcode = '22023', message = 'This entry is not finished'; end if;
      continue;
    end if;
    v_limit := case v_key when 'text' then 10000 when 'url' then 512 when 'note' then 140 when 'question' then 300 else 200 end;
    if char_length(v_value) > v_limit then
      raise exception using errcode = '22023', message = 'This entry is too long';
    end if;
    v_result := v_result || jsonb_build_object(v_key, v_value);
  end loop;
  if p_type = 'tulip' and ((v_result ->> 'url') !~ '^https://[A-Za-z0-9.-]+\.[A-Za-z0-9-]+(:[0-9]{1,5})?([/?#][^[:space:][:cntrl:]]*)?$' or position(chr(92) in v_result ->> 'url') > 0) then
    raise exception using errcode = '22023', message = 'Use an https song link';
  end if;
  if p_type = 'hydrangea' then
    if not (v_result ->> 'mood') = any ('{calm,joyful,tender,energized,low,tense,other}'::text[])
      or (v_result ? 'mood2' and (not (v_result ->> 'mood2') = any ('{calm,joyful,tender,energized,low,tense}'::text[])
        or v_result ->> 'mood2' = v_result ->> 'mood' or v_result ->> 'mood' = 'other'))
      or (v_result ->> 'mood' = 'other' and not v_result ? 'note') then
      raise exception using errcode = '22023', message = 'Choose a mood';
    end if;
  end if;
  return v_result;
end $$;

create function journal.ensure_garden(p_time_zone text) returns journal.gardens
language plpgsql security definer set search_path = pg_catalog as $$
declare v_user uuid := journal.require_user(); v journal.gardens;
begin
  insert into journal.gardens(user_id, time_zone)
    values (v_user, case when journal.valid_zone(p_time_zone) then p_time_zone else 'UTC' end)
    on conflict (user_id) do nothing;
  select * into v from journal.gardens where user_id = v_user;
  return v;
end $$;

create function journal.update_garden(p_name text, p_time_zone text) returns journal.gardens
language plpgsql security definer set search_path = pg_catalog as $$
declare v_user uuid := journal.require_user(); v journal.gardens;
begin
  if coalesce(char_length(journal.clean(p_name)), 0) not between 1 and 60 then
    raise exception using errcode = '22023', message = 'Use a name of 1 to 60 characters';
  end if;
  if not journal.valid_zone(p_time_zone) then
    raise exception using errcode = '22023', message = 'Unknown time zone';
  end if;
  update journal.gardens set name = journal.clean(p_name), time_zone = p_time_zone
    where user_id = v_user returning * into v;
  return v;
end $$;

-- Turning sharing off forgets the token, so an old link never works again.
create function journal.set_sharing(p_enabled boolean) returns uuid
language plpgsql security definer set search_path = pg_catalog as $$
declare v_user uuid := journal.require_user(); v_token uuid;
begin
  update journal.gardens set share_token = case when p_enabled then coalesce(share_token, gen_random_uuid()) end
    where user_id = v_user returning share_token into v_token;
  return v_token;
end $$;

-- The garden row lock serializes one person's writes, so two first entries at
-- once still plant a single flower and a day never counts twice.
create function journal.write_entry_at(p_user uuid, p_now timestamptz, p_request_id uuid, p_type text, p_payload jsonb, p_intention text)
returns jsonb language plpgsql security invoker set search_path = pg_catalog as $$
declare
  v_garden journal.gardens; v_clock record; v_plant journal.plants; v_entry journal.entries;
  v_payload jsonb; v_target smallint; v_grew boolean; v_bloomed boolean := false; v_intention text;
begin
  select * into v_garden from journal.gardens where user_id = p_user for update;
  if not found then raise exception using errcode = '22023', message = 'Open your garden first'; end if;
  if p_request_id is null then raise exception using errcode = '22023', message = 'Invalid entry'; end if;
  select * into v_entry from journal.entries where user_id = p_user and request_id = p_request_id;
  if found then
    select * into v_plant from journal.plants where id = v_entry.plant_id;
    return jsonb_build_object('entry', to_jsonb(v_entry), 'plant', to_jsonb(v_plant), 'grew', false, 'bloomed', false);
  end if;
  select growth_target into v_target from journal.flower_types where type_key = p_type;
  if not found then raise exception using errcode = '22023', message = 'Unknown flower'; end if;
  select * into v_clock from journal.clock_at(p_now, v_garden.time_zone);
  if p_type = 'moonflower' and not v_clock.moonflower_open then
    raise exception using errcode = '22023', message = 'The moonflower opens from 10 p.m. to 4 a.m.';
  end if;
  if (select count(*) from journal.entries where user_id = p_user and entry_day = v_clock.garden_day) >= 200 then
    raise exception using errcode = '22023', message = 'That is a lot for one day. Come back tomorrow.';
  end if;
  v_payload := journal.validate_payload(p_type, p_payload);
  if p_type in ('sunflower', 'bluebell') then
    if split_part(v_payload ->> 'path', '/', 1) <> p_user::text
      or not exists (select 1 from storage.objects o where o.bucket_id = 'journal-media' and o.name = v_payload ->> 'path'
        and (o.metadata ->> 'mimetype') like case p_type when 'sunflower' then 'image/%' else 'audio/%' end)
      or exists (select 1 from journal.entries e where e.user_id = p_user and e.payload ->> 'path' = v_payload ->> 'path') then
      raise exception using errcode = '22023', message = 'The upload is missing. Try again.';
    end if;
  end if;

  select * into v_plant from journal.plants where user_id = p_user and type_key = p_type and bloomed_at is null;
  if not found then
    if p_type = 'dandelion' then
      v_intention := journal.clean(p_intention);
      if coalesce(char_length(v_intention), 0) not between 1 and 500 then
        raise exception using errcode = '22023', message = 'Name an intention for this dandelion';
      end if;
    end if;
    insert into journal.plants(user_id, type_key, position, seed, planted_at, intention)
      values (p_user, p_type, (select coalesce(max(position), 0) + 1 from journal.plants where user_id = p_user),
        ('x' || substr(md5(gen_random_uuid()::text), 1, 13))::bit(52)::bigint, p_now, v_intention)
      returning * into v_plant;
  end if;
  -- Each peony entry is the next step of one goal; other flowers grow once a day.
  if p_type = 'peony' then v_payload := v_payload || jsonb_build_object('step', v_plant.growth + 1); end if;
  insert into journal.entries(user_id, plant_id, type_key, request_id, entry_day, payload, created_at, updated_at)
    values (p_user, v_plant.id, p_type, p_request_id, v_clock.garden_day, v_payload, p_now, p_now) returning * into v_entry;
  v_grew := p_type = 'peony' or v_plant.last_grown_day is null or v_clock.garden_day > v_plant.last_grown_day;
  if v_grew then
    v_bloomed := v_plant.growth + 1 >= v_target;
    update journal.plants set growth = growth + 1, last_grown_day = v_clock.garden_day,
      bloomed_at = case when v_bloomed then p_now end where id = v_plant.id returning * into v_plant;
  end if;
  return jsonb_build_object('entry', to_jsonb(v_entry), 'plant', to_jsonb(v_plant), 'grew', v_grew, 'bloomed', v_bloomed);
end $$;

create function journal.write_entry(p_request_id uuid, p_type text, p_payload jsonb, p_intention text default null)
returns jsonb language sql security definer set search_path = pg_catalog as $$
  select journal.write_entry_at(journal.require_user(), clock_timestamp(), p_request_id, p_type, p_payload, p_intention);
$$;

-- What an entry answers or contains (question, step, file) is fixed; the words
-- around it can change at any time. Growth never changes here.
create function journal.update_entry(p_id uuid, p_payload jsonb) returns journal.entries
language plpgsql security definer set search_path = pg_catalog as $$
declare v_user uuid := journal.require_user(); v journal.entries; v_payload jsonb;
begin
  select * into v from journal.entries where id = p_id and user_id = v_user for update;
  if not found then raise exception using errcode = '22023', message = 'This entry is gone'; end if;
  v_payload := journal.validate_payload(v.type_key,
    (p_payload - 'step' - 'question' - 'path') || (select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(v.payload) where key in ('question', 'path')));
  if v.payload ? 'step' then v_payload := v_payload || jsonb_build_object('step', v.payload -> 'step'); end if;
  update journal.entries set payload = v_payload, updated_at = clock_timestamp() where id = v.id returning * into v;
  return v;
end $$;

-- Returns the attached file's path, if any, for the caller to remove.
create function journal.delete_entry(p_id uuid) returns text
language plpgsql security definer set search_path = pg_catalog as $$
declare v_payload jsonb;
begin
  delete from journal.entries where id = p_id and user_id = journal.require_user() returning payload into v_payload;
  return v_payload ->> 'path';
end $$;

create function journal.fulfill_dandelion(p_plant_id uuid) returns journal.plants
language plpgsql security definer set search_path = pg_catalog as $$
declare v journal.plants;
begin
  update journal.plants set fulfilled_at = coalesce(fulfilled_at, clock_timestamp())
    where id = p_plant_id and user_id = journal.require_user() and type_key = 'dandelion' and bloomed_at is not null
    returning * into v;
  if not found then raise exception using errcode = '22023', message = 'This dandelion is still growing'; end if;
  return v;
end $$;

-- One read for the garden and profile. Runs as the caller, so RLS applies.
create function journal.garden_state() returns jsonb
language sql stable security invoker set search_path = pg_catalog as $$
  with g as (select * from journal.gardens where user_id = auth.uid()),
  c as (select k.* from g, lateral journal.clock_at(now(), g.time_zone) k),
  days as (select distinct entry_day as d from journal.entries where user_id = auth.uid()),
  runs as (select max(d) as last_day, count(*)::integer as len
    from (select d, d - (row_number() over (order by d))::integer as grp from days) x group by grp)
  select jsonb_build_object(
    'garden', to_jsonb(g), 'garden_day', c.garden_day, 'next_rollover_at', c.next_rollover_at,
    'moonflower_open', c.moonflower_open,
    'plants', (select coalesce(jsonb_agg(to_jsonb(p) order by p.position), '[]') from journal.plants p where p.user_id = auth.uid()),
    'today', (select coalesce(jsonb_agg(distinct e.type_key), '[]') from journal.entries e where e.user_id = auth.uid() and e.entry_day = c.garden_day),
    'moods', (select coalesce(jsonb_object_agg(m.plant_id, m.payload), '{}') from (
      select distinct on (plant_id) plant_id, payload from journal.entries
      where user_id = auth.uid() and type_key = 'hydrangea' order by plant_id, created_at desc) m),
    'entry_count', (select count(*) from journal.entries where user_id = auth.uid()),
    'days_written', (select count(*) from days),
    -- Today not yet written does not break a streak that ran through yesterday.
    'current_streak', coalesce((select len from runs where last_day >= c.garden_day - 1 order by last_day desc limit 1), 0),
    'longest_streak', coalesce((select max(len) from runs), 0))
  from g, c;
$$;

-- The only function a visitor may call: how the garden looks, never what was
-- written, felt, intended or when.
create function journal.shared_garden(p_token uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog as $$
  select jsonb_build_object('name', g.name, 'plants', (
    select coalesce(jsonb_agg(jsonb_build_object('type_key', p.type_key, 'seed', p.seed, 'growth', p.growth,
      'bloomed', p.bloomed_at is not null) order by p.position), '[]')
    from journal.plants p where p.user_id = g.user_id))
  from journal.gardens g where g.share_token = p_token;
$$;

-- Logins are shared with the other application on this database. Its reserved
-- accounts keep their login; only their journal is removed.
create function journal.has_reserved_login(p_user uuid) returns boolean
language plpgsql stable security invoker set search_path = pg_catalog as $$
begin
  if to_regclass('private.garden_members') is null then return false; end if;
  return exists (select 1 from private.garden_members m join auth.users u on u.id = p_user
    where m.user_id = p_user or m.allowed_email = lower(btrim(u.email)));
end $$;

create function journal.delete_account() returns text
language plpgsql security definer set search_path = pg_catalog as $$
declare v_user uuid := journal.require_user();
begin
  if exists (select 1 from storage.objects where bucket_id = 'journal-media' and (storage.foldername(name))[1] = v_user::text) then
    raise exception using errcode = '22023', message = 'Remove uploaded files first';
  end if;
  delete from journal.gardens where user_id = v_user;
  if journal.has_reserved_login(v_user) then return 'journal'; end if;
  delete from auth.users where id = v_user;
  return 'account';
end $$;

-- Supabase Auth calls this before creating a login. Reserved addresses keep
-- the other application's own rules; anyone else may join by Google or email.
create function journal.before_user_created(event jsonb) returns jsonb
language plpgsql stable security invoker set search_path = pg_catalog as $$
declare v_email text := lower(btrim(event #>> '{user,email}')); v_reserved boolean := false;
begin
  if to_regclass('private.garden_members') is not null then
    select exists (select 1 from private.garden_members where allowed_email = v_email) into v_reserved;
  end if;
  if v_reserved then return public.before_user_created(event); end if;
  if coalesce(v_email, '') <> '' and event #>> '{user,app_metadata,provider}' in ('google', 'email')
    and event #> '{user,is_anonymous}' is distinct from 'true'::jsonb then
    return '{}'::jsonb;
  end if;
  return '{"error":{"http_code":403,"message":"This sign-in method is not available."}}'::jsonb;
end $$;

-- Private files under {user id}/{file}. Policies name the bucket, so no other
-- bucket gains access.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values
  ('journal-media', 'journal-media', false, 12582912, array['image/jpeg','image/webp','audio/webm','audio/mp4']);
create function journal.may_upload(p_name text) returns boolean
language sql stable security definer set search_path = pg_catalog as $$
  select p_name ~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}\.(jpg|webp|webm|m4a)$')
    and (select count(*) from storage.objects where bucket_id = 'journal-media'
      and (storage.foldername(name))[1] = auth.uid()::text and created_at > now() - interval '1 day') < 40;
$$;
create policy journal_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'journal-media' and journal.may_upload(name));
create policy journal_media_select on storage.objects for select to authenticated
  using (bucket_id = 'journal-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy journal_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'journal-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

revoke all on all functions in schema journal from public, anon, authenticated, service_role;
grant execute on function journal.ensure_garden(text), journal.update_garden(text,text), journal.set_sharing(boolean),
  journal.write_entry(uuid,text,jsonb,text), journal.update_entry(uuid,jsonb), journal.delete_entry(uuid),
  journal.fulfill_dandelion(uuid), journal.garden_state(), journal.clock_at(timestamptz,text),
  journal.delete_account(), journal.may_upload(text) to authenticated;
grant execute on function journal.shared_garden(uuid) to anon, authenticated;
grant execute on function journal.before_user_created(jsonb) to supabase_auth_admin;
