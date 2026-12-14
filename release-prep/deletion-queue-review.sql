-- Staging review only; do not apply until deletion processing is ready.
begin;
create table public.mia_account_deletion_requests (
  user_id uuid primary key references auth.users(id) on delete cascade,
  requested_at timestamptz not null default now()
);
alter table public.mia_account_deletion_requests enable row level security;
revoke all on public.mia_account_deletion_requests from public, anon, authenticated;
grant select, insert on public.mia_account_deletion_requests to service_role;
create function public.mia_request_account_deletion(p_user_id uuid)
returns timestamptz language plpgsql security invoker set search_path='' as $$
declare requested timestamptz;
begin
  insert into public.mia_account_deletion_requests(user_id) values(p_user_id)
    on conflict(user_id) do nothing;
  select requested_at into requested from public.mia_account_deletion_requests where user_id=p_user_id;
  return requested;
end;
$$;
revoke all on function public.mia_request_account_deletion(uuid) from public, anon, authenticated;
grant execute on function public.mia_request_account_deletion(uuid) to service_role;
commit;
