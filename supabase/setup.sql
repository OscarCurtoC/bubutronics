-- Bubutronics: run once in Supabase > SQL Editor.
-- Only the people listed in "members" can read or write. Nobody else, even with the public key.

create table public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  person text not null unique check (person in ('a', 'b'))
);

create table public.records (
  id text primary key,
  kind text not null,
  data jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid
);
create index records_updated_at on public.records (updated_at);

-- The server sets the time, so a phone with a wrong clock cannot break the sync.
create function public.stamp_record() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger stamp_record before insert or update on public.records
  for each row execute function public.stamp_record();

-- Outside the exposed schema, so it cannot be called from the internet.
create schema if not exists private;
create function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where user_id = (select auth.uid()))
$$;
revoke all on function private.is_member() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_member() to authenticated;

alter table public.members enable row level security;
alter table public.records enable row level security;

revoke all on public.members, public.records from anon, authenticated;
grant select on public.members to authenticated;
grant select, insert, update on public.records to authenticated;
grant select on public.records to service_role; -- daily backup

create policy "own membership" on public.members for select to authenticated
  using (user_id = (select auth.uid()));
create policy "members read" on public.records for select to authenticated
  using ((select private.is_member()));
create policy "members insert" on public.records for insert to authenticated
  with check ((select private.is_member()));
create policy "members update" on public.records for update to authenticated
  using ((select private.is_member())) with check ((select private.is_member()));

alter publication supabase_realtime add table public.records;
