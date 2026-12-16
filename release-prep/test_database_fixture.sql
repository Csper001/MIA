\set ON_ERROR_STOP on
-- Disposable PostgreSQL fixture only. Never run in Supabase or a shared database.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users(id uuid primary key);
create table public.mia_credit_accounts(
 user_id uuid primary key references auth.users(id) on delete cascade,
 free_credits integer not null default 1 constraint mia_credit_accounts_free_credits_check check(free_credits between 0 and 1),
 paid_credits integer not null default 0 check(paid_credits>=0)
);
create table public.mia_generation_requests(
 request_id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
 credit_type text not null, status text not null, created_at timestamptz not null default now()
);
-- Mirror existing credit RPC logic from the reviewed database, not a full production schema.
create function public.mia_reserve_credit(p_user_id uuid,p_request_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare kind text;
begin
 insert into public.mia_credit_accounts(user_id) values(p_user_id) on conflict(user_id) do nothing;
 update public.mia_credit_accounts set free_credits=free_credits-1 where user_id=p_user_id and free_credits>0;
 if found then kind:='free';
 else
  update public.mia_credit_accounts set paid_credits=paid_credits-1 where user_id=p_user_id and paid_credits>0;
  if not found then return 'insufficient'; end if;
  kind:='paid';
 end if;
 insert into public.mia_generation_requests(request_id,user_id,credit_type,status)
 values(p_request_id,p_user_id,kind,'reserved');
 return kind;
end;
$$;
create function public.mia_finish_credit(p_user_id uuid,p_request_id uuid,p_success boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare old_kind text;
begin
 update public.mia_generation_requests set status=case when p_success then 'completed' else 'refunded' end
 where request_id=p_request_id and user_id=p_user_id and status='reserved' returning credit_type into old_kind;
 if old_kind is null then return false; end if;
 if not p_success then
  if old_kind='free' then update public.mia_credit_accounts set free_credits=free_credits+1 where user_id=p_user_id;
  else update public.mia_credit_accounts set paid_credits=paid_credits+1 where user_id=p_user_id; end if;
 end if;
 return true;
end;
$$;
revoke all on function public.mia_reserve_credit(uuid,uuid),public.mia_finish_credit(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.mia_reserve_credit(uuid,uuid),public.mia_finish_credit(uuid,uuid,boolean) to service_role;
insert into auth.users values('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000003');
insert into public.mia_credit_accounts(user_id) values('00000000-0000-4000-8000-000000000003');
\ir credit-and-attempt-guards-review.sql
\ir deletion-queue-review.sql
-- Existing account balance unchanged; new account has three credits.
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001';
 b uuid:='00000000-0000-4000-8000-000000000002';
 old uuid:='00000000-0000-4000-8000-000000000003';
 r1 uuid:='10000000-0000-4000-8000-000000000001';
 r2 uuid:='10000000-0000-4000-8000-000000000002';
 r3 uuid:='10000000-0000-4000-8000-000000000003';
 r4 uuid:='10000000-0000-4000-8000-000000000004';
begin
 if (select free_credits from public.mia_credit_accounts where user_id=old)<>1 then raise exception 'Existing balance changed'; end if;
 if public.mia_reserve_credit(a,r1)<>'free' or public.mia_reserve_credit(a,r2)<>'free' or public.mia_reserve_credit(a,r3)<>'free' then raise exception 'Three credit reservations failed'; end if;
 if public.mia_reserve_credit(a,r4)<>'insufficient' then raise exception 'Fourth credit incorrectly granted'; end if;
 if not public.mia_finish_credit(a,r1,true) then raise exception 'Finalization failed'; end if;
 if not public.mia_finish_credit(a,r2,false) then raise exception 'Refund failed'; end if;
 if public.mia_finish_credit(a,r2,false) then raise exception 'Double refund'; end if;
 if (select free_credits from public.mia_credit_accounts where user_id=a)<>1 then raise exception 'Incorrect refund balance'; end if;
 if public.mia_finish_credit(b,r3,false) then raise exception 'Cross-user refund'; end if;
 raise notice 'PASS: three credits, fourth rejected, refund once, existing balance preserved';
end;
$$;
set role service_role;
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001';
 b uuid:='00000000-0000-4000-8000-000000000002';
 r1 uuid:='20000000-0000-4000-8000-000000000001';
 r2 uuid:='20000000-0000-4000-8000-000000000002';
 stamp timestamptz;
begin
 if not public.mia_claim_durable_attempt('makeover',2,3) then raise exception 'First attempt blocked'; end if;
 if not public.mia_claim_durable_attempt('makeover',2,3) then raise exception 'Second attempt blocked'; end if;
 if public.mia_claim_durable_attempt('makeover',2,3) then raise exception 'Daily cap exceeded'; end if;
 if not public.mia_claim_durable_attempt('makeover',5,3) then raise exception 'Monthly third attempt blocked'; end if;
 if public.mia_claim_durable_attempt('makeover',5,3) then raise exception 'Monthly cap exceeded'; end if;
 if public.mia_claim_durable_attempt('advice',0,3) then raise exception 'Zero cap allowed'; end if;
 if not public.mia_claim_durable_attempt('advice',1,1) then raise exception 'Separate advice cap failed'; end if;
 raise notice 'PASS: daily/monthly caps and disabled limit';
 if not public.mia_begin_makeover_for_deletion_guard(a,r1) then raise exception 'Start failed'; end if;
 stamp:=public.mia_request_account_deletion(a);
 if stamp is null or stamp<>public.mia_request_account_deletion(a) then raise exception 'Queue not idempotent'; end if;
 if public.mia_begin_makeover_for_deletion_guard(a,r2) then raise exception 'Deletion guard bypass'; end if;
 if not public.mia_begin_makeover_for_deletion_guard(b,r2) then raise exception 'Other user blocked'; end if;
 if not exists(select 1 from public.mia_active_makeovers where user_id=a and request_id=r1) then raise exception 'Active generation lost'; end if;
 perform public.mia_end_makeover_for_deletion_guard(b,r1);
 if not exists(select 1 from public.mia_active_makeovers where user_id=a and request_id=r1) then raise exception 'Cross-user cleanup'; end if;
 perform public.mia_end_makeover_for_deletion_guard(a,r1);
 if exists(select 1 from public.mia_active_makeovers where user_id=a) then raise exception 'Active cleanup failed'; end if;
 raise notice 'PASS: deletion request and active-render guards, user isolation';
end;
$$;
reset role;
do $$
begin
 if has_function_privilege('anon','public.mia_claim_durable_attempt(text,integer,integer)','execute') or has_function_privilege('authenticated','public.mia_request_account_deletion(uuid)','execute') then raise exception 'Public function permissions'; end if;
 if has_table_privilege('authenticated','public.mia_account_deletion_requests','select') then raise exception 'Public deletion queue'; end if;
 raise notice 'PASS: restricted database permissions';
end;
$$;
\echo DATABASE FIXTURE TESTS PASSED
