-- Production-only Apple consumable ledger. Do not apply to the isolated sandbox.
begin;
create table public.mia_apple_production_purchases (
  environment text not null check (environment = 'Production'),
  transaction_id text not null check (transaction_id ~ '^[0-9]{1,64}$'),
  user_id uuid references auth.users(id) on delete set null,
  product_id text not null check (product_id = 'com.miahomeai.mobile.credits3'),
  credits integer not null check (credits = 3),
  created_at timestamptz not null default now(),
  primary key (environment, transaction_id)
);
create index mia_apple_production_purchases_user_id_idx
  on public.mia_apple_production_purchases(user_id);
alter table public.mia_apple_production_purchases enable row level security;
revoke all on public.mia_apple_production_purchases from public, anon, authenticated, service_role;
grant select, insert on public.mia_apple_production_purchases to service_role;

-- Invoke only from the trusted backend after Apple signature and account binding verification.
create function public.mia_grant_apple_production_credits(
  p_user_id uuid, p_environment text, p_transaction_id text
) returns text language plpgsql security invoker set search_path = '' as $$
declare existing_owner uuid;
begin
  if p_user_id is null or p_environment is distinct from 'Production'
     or p_transaction_id is null or p_transaction_id !~ '^[0-9]{1,64}$' then
    raise exception 'Invalid production purchase';
  end if;
  -- Same per-user lock as the existing account deletion request.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text,837492));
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
$$;
revoke all on function public.mia_grant_apple_production_credits(uuid,text,text) from public, anon, authenticated, service_role;
grant execute on function public.mia_grant_apple_production_credits(uuid,text,text) to service_role;
commit;
