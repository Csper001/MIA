-- App Review sandbox receipts are not paid credits.
-- Only manually enrolled, dedicated review identities can use this ledger.
create table public.mia_apple_review_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  enabled boolean not null default true,
  test_credits integer not null default 0 check(test_credits >= 0),
  total_granted integer not null default 0 check(total_granted between 0 and 30),
  check(test_credits<=total_granted)
);
create table public.mia_apple_review_purchases (
  transaction_id text primary key check(transaction_id ~ '^[0-9]{1,64}$'),
  user_id uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now()
);
create index mia_review_purchase_owner_idx on public.mia_apple_review_purchases(user_id);
alter table public.mia_apple_review_accounts enable row level security;
alter table public.mia_apple_review_purchases enable row level security;
revoke all on public.mia_apple_review_accounts,public.mia_apple_review_purchases from public,anon,authenticated,service_role;
grant select,update(test_credits,total_granted) on public.mia_apple_review_accounts to service_role;
grant select,insert on public.mia_apple_review_purchases to service_role;

create function public.mia_apple_account_mode(p_user_id uuid) returns text
language sql stable security invoker set search_path='' as $$
 select coalesce((select case when r.enabled and r.expires_at>now() then 'review' else 'review_disabled' end
    from public.mia_apple_review_accounts r where r.user_id=p_user_id),'customer');
$$;
revoke all on function public.mia_apple_account_mode(uuid) from public,anon,authenticated;
grant execute on function public.mia_apple_account_mode(uuid) to service_role;

create function public.mia_grant_apple_review_credits(p_user_id uuid,p_environment text,p_transaction_id text)
returns text language plpgsql security invoker set search_path='' as $$
declare existing_owner uuid;
begin
  if p_user_id is null or p_environment is distinct from 'Sandbox' or
    p_transaction_id is null or p_transaction_id !~ '^[0-9]{1,64}$' then
    raise exception 'Invalid review purchase';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,837492));
  if public.mia_apple_account_mode(p_user_id) <> 'review' or
    exists(select 1 from public.mia_account_deletion_requests where user_id=p_user_id) then
    raise exception 'Review account not eligible';
  end if;
  insert into public.mia_apple_review_purchases(transaction_id,user_id)
    values(p_transaction_id,p_user_id) on conflict(transaction_id) do nothing;
  if not found then
    select user_id into existing_owner from public.mia_apple_review_purchases where transaction_id=p_transaction_id;
    if existing_owner is distinct from p_user_id then raise exception 'Purchase is not assignable'; end if;
    return 'already_recorded';
  end if;
  update public.mia_apple_review_accounts set test_credits=test_credits+3,total_granted=total_granted+3
    where user_id=p_user_id and enabled and expires_at>now() and total_granted<=27;
  if not found then raise exception 'Review credit cap or expiration'; end if;
  return 'review_granted';
end; $$;
revoke all on function public.mia_grant_apple_review_credits(uuid,text,text) from public,anon,authenticated;
grant execute on function public.mia_grant_apple_review_credits(uuid,text,text) to service_role;

-- Preserve existing request records and normal credit behavior; only extend the
-- accounting discriminator to make the isolated refund path unambiguous.
alter table public.mia_generation_requests drop constraint mia_generation_requests_credit_type_check;
alter table public.mia_generation_requests add constraint mia_generation_requests_credit_type_check
  check(credit_type in ('free','paid','review'));
CREATE OR REPLACE FUNCTION public.mia_get_or_create_credits(p_user_id uuid)
 RETURNS TABLE(free_credits integer, paid_credits integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare mode text := public.mia_apple_account_mode(p_user_id);
begin
  if mode='review_disabled' then return query select 0,0; return; end if;
  insert into public.mia_credit_accounts(user_id) values(p_user_id)
  on conflict(user_id) do nothing;
  return query select c.free_credits,case when mode='review' then coalesce((select r.test_credits from public.mia_apple_review_accounts r where r.user_id=p_user_id),0) else c.paid_credits end
    from public.mia_credit_accounts c where c.user_id=p_user_id;
end; $function$;

CREATE OR REPLACE FUNCTION public.mia_reserve_credit(p_user_id uuid, p_request_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare kind text; mode text;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,837492));
  mode:=public.mia_apple_account_mode(p_user_id);
  if mode='review_disabled' then return 'insufficient'; end if;
  insert into public.mia_credit_accounts(user_id) values(p_user_id)
  on conflict(user_id) do nothing;
  -- The account row is locked by the UPDATE, preventing double-spending.
  update public.mia_credit_accounts
    set free_credits=free_credits-1
    where user_id=p_user_id and free_credits>0;
  if found then
    kind:='free';
  elsif mode='review' then
    update public.mia_apple_review_accounts set test_credits=test_credits-1 where user_id=p_user_id and enabled and expires_at>now() and test_credits>0;
    if not found then return 'insufficient'; end if;
    kind:='review';
  else
    update public.mia_credit_accounts
      set paid_credits=paid_credits-1
      where user_id=p_user_id and paid_credits>0;
    if not found then return 'insufficient'; end if;
    kind:='paid';
  end if;
  insert into public.mia_generation_requests(request_id,user_id,credit_type,status)
    values(p_request_id,p_user_id,kind,'reserved');
  return kind;
end; $function$;

CREATE OR REPLACE FUNCTION public.mia_finish_credit(p_user_id uuid, p_request_id uuid, p_success boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare old_kind text;
begin
  update public.mia_generation_requests
    set status=case when p_success then 'completed' else 'refunded' end
    where request_id=p_request_id and user_id=p_user_id and status='reserved'
    returning credit_type into old_kind;
  if old_kind is null then return false; end if;
  if not p_success then
    if old_kind='free' then
      update public.mia_credit_accounts set free_credits=free_credits+1 where user_id=p_user_id;
    elsif old_kind='review' then
      update public.mia_apple_review_accounts set test_credits=test_credits+1 where user_id=p_user_id;
    else
      update public.mia_credit_accounts set paid_credits=paid_credits+1 where user_id=p_user_id;
    end if;
  end if;
  return true;
end; $function$;

CREATE OR REPLACE FUNCTION public.mia_reconcile_stale_credits(p_user_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare rec record; fixed integer := 0;
begin
  for rec in
    select r.request_id, r.credit_type,
      exists(select 1 from public.mia_saved_makeovers s where s.request_id=r.request_id and s.user_id=r.user_id) as has_image
    from public.mia_generation_requests r
    where r.user_id=p_user_id and r.status='reserved'
      and r.created_at < now() - interval '30 minutes'
    for update of r skip locked
  loop
    if rec.has_image then
      update public.mia_generation_requests set status='completed'
      where request_id=rec.request_id and status='reserved';
    else
      update public.mia_generation_requests set status='refunded'
      where request_id=rec.request_id and status='reserved';
      if rec.credit_type='free' then
        update public.mia_credit_accounts set free_credits=free_credits+1 where user_id=p_user_id;
      elsif rec.credit_type='review' then
        update public.mia_apple_review_accounts set test_credits=test_credits+1 where user_id=p_user_id;
      else
        update public.mia_credit_accounts set paid_credits=paid_credits+1 where user_id=p_user_id;
      end if;
    end if;
    fixed:=fixed+1;
  end loop;
  return fixed;
end;
$function$;

CREATE OR REPLACE FUNCTION public.mia_grant_apple_production_credits(p_user_id uuid, p_environment text, p_transaction_id text)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare existing_owner uuid;
begin
  if p_user_id is null or p_environment is distinct from 'Production'
     or p_transaction_id is null or p_transaction_id !~ '^[0-9]{1,64}$' then
    raise exception 'Invalid production purchase';
  end if;
  -- Same per-user lock as the existing account deletion request.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,837492));
  if public.mia_apple_account_mode(p_user_id) <> 'customer' then raise exception 'Account not eligible for production purchases'; end if;
  if exists(select 1 from public.mia_account_deletion_requests where user_id=p_user_id) then
    raise exception 'Account deletion pending';
  end if;
  insert into public.mia_apple_production_purchases(environment,transaction_id,user_id,product_id,credits)
    values('Production',p_transaction_id,p_user_id,'com.miahomeai.mobile.credits3',3)
    on conflict(environment,transaction_id) do nothing;
  if not found then
    select user_id into existing_owner from public.mia_apple_production_purchases
      where environment='Production' and transaction_id=p_transaction_id;
    if existing_owner is distinct from p_user_id then
      raise exception 'Purchase is not assignable';
    end if;
    return 'already_recorded';
  end if;
  insert into public.mia_credit_accounts(user_id) values(p_user_id) on conflict(user_id) do nothing;
  update public.mia_credit_accounts set paid_credits=paid_credits+3 where user_id=p_user_id;
  if not found then raise exception 'Credit grant failed'; end if;
  return 'production_granted';
end;
$function$;

revoke all on function public.mia_get_or_create_credits(uuid) from public,anon,authenticated;
grant execute on function public.mia_get_or_create_credits(uuid) to service_role;
revoke all on function public.mia_reserve_credit(uuid,uuid) from public,anon,authenticated;
grant execute on function public.mia_reserve_credit(uuid,uuid) to service_role;
revoke all on function public.mia_finish_credit(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.mia_finish_credit(uuid,uuid,boolean) to service_role;
revoke all on function public.mia_reconcile_stale_credits(uuid) from public,anon,authenticated;
grant execute on function public.mia_reconcile_stale_credits(uuid) to service_role;
revoke all on function public.mia_grant_apple_production_credits(uuid,text,text) from public,anon,authenticated;
grant execute on function public.mia_grant_apple_production_credits(uuid,text,text) to service_role;
