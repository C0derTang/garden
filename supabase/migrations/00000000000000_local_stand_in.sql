-- LOCAL ONLY. The hosted database is shared with an invite-only application
-- whose signup hook admits only reserved addresses. This stand-in gives local
-- and CI databases the same shape so the delegation can be tested.
create schema if not exists journal;
create schema if not exists private;
create table private.garden_members (
  member_id smallint primary key,
  allowed_email text not null unique,
  user_id uuid unique
);
alter table private.garden_members enable row level security;
grant usage on schema private to supabase_auth_admin;
grant select on private.garden_members to supabase_auth_admin;
create policy auth_reads on private.garden_members for select to supabase_auth_admin using (true);
create function public.before_user_created(event jsonb) returns jsonb
language sql stable set search_path = pg_catalog as $$
  select case when event #>> '{user,app_metadata,provider}' = 'google'
    and exists (select 1 from private.garden_members where allowed_email = lower(event #>> '{user,email}'))
  then '{}'::jsonb else '{"error":{"http_code":403,"message":"Private."}}'::jsonb end;
$$;
revoke all on function public.before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.before_user_created(jsonb) to supabase_auth_admin;
