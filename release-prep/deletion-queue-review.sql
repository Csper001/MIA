-- Staging review only; do not apply until deletion processing is ready.
begin;
create table public.mia_account_deletion_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  requested_at timestamptz not null default now()
);
alter table public.mia_account_deletion_requests enable row level security;
revoke all on public.mia_account_deletion_requests from public, anon, authenticated;
grant select, insert on public.mia_account_deletion_requests to service_role;
-- Track all new paid/free/beta image requests, even before a credit is reserved.
-- A crash leaves an active row and blocks deletion until an operator reconciles it.
create table public.mia_active_makeovers (
  request_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  started_at timestamptz not null default now()
);
create index on public.mia_active_makeovers(user_id);
alter table public.mia_active_makeovers enable row level security;
revoke all on public.mia_active_makeovers from public, anon, authenticated;
grant select, insert, delete on public.mia_active_makeovers to service_role;
create function public.mia_begin_makeover_for_deletion_guard(p_user_id uuid,p_request_id uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,837492));
  if exists(select 1 from public.mia_account_deletion_requests where user_id=p_user_id) then
    return false;
  end if;
  insert into public.mia_active_makeovers(user_id,request_id) values(p_user_id,p_request_id);
  return true;
end;
$$;
revoke all on function public.mia_begin_makeover_for_deletion_guard(uuid,uuid) from public, anon, authenticated;
grant execute on function public.mia_begin_makeover_for_deletion_guard(uuid,uuid) to service_role;
create function public.mia_end_makeover_for_deletion_guard(p_user_id uuid,p_request_id uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  delete from public.mia_active_makeovers where user_id=p_user_id and request_id=p_request_id;
  return true;
end;
$$;
revoke all on function public.mia_end_makeover_for_deletion_guard(uuid,uuid) from public, anon, authenticated;
grant execute on function public.mia_end_makeover_for_deletion_guard(uuid,uuid) to service_role;
create function public.mia_request_account_deletion(p_user_id uuid)
returns timestamptz language plpgsql security invoker set search_path='' as $$
declare requested timestamptz;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,837492));
  insert into public.mia_account_deletion_requests(user_id) values(p_user_id)
    on conflict(user_id) do nothing;
  select requested_at into requested from public.mia_account_deletion_requests where user_id=p_user_id;
  return requested;
end;
$$;
revoke all on function public.mia_request_account_deletion(uuid) from public, anon, authenticated;
grant execute on function public.mia_request_account_deletion(uuid) to service_role;
commit;
