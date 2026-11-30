-- Apply only after approval; no credits or payment changes.
begin;
create table public.mia_mobile_test_allowance (
 user_id uuid primary key references auth.users(id) on delete cascade,
 attempts integer not null default 0 check (attempts between 0 and 5)
);
alter table public.mia_mobile_test_allowance enable row level security;
revoke all on public.mia_mobile_test_allowance from public, anon, authenticated;
create function public.mia_claim_mobile_test_slot(p_user_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
 update public.mia_mobile_test_allowance set attempts=attempts+1
 where user_id=p_user_id and attempts<5;
 return found;
end;
$$;
revoke all on function public.mia_claim_mobile_test_slot(uuid) from public, anon, authenticated;
grant execute on function public.mia_claim_mobile_test_slot(uuid) to service_role;
commit;
