-- REVIEW ONLY. Not applied to production. Run against staging first.
begin;
alter table public.mia_credit_accounts drop constraint mia_credit_accounts_free_credits_check;
alter table public.mia_credit_accounts add constraint mia_credit_accounts_free_credits_check check (free_credits between 0 and 3);
alter table public.mia_credit_accounts alter column free_credits set default 3;
-- Existing balances remain unchanged.
create table public.mia_durable_attempt_daily (
  day_utc date not null,
  kind text not null check (kind in ('makeover','advice')),
  attempts integer not null default 0 check (attempts >= 0),
  primary key(day_utc,kind)
);
alter table public.mia_durable_attempt_daily enable row level security;
revoke all on public.mia_durable_attempt_daily from public, anon, authenticated;
grant select,insert,update on public.mia_durable_attempt_daily to service_role;
create function public.mia_claim_durable_attempt(p_kind text,p_daily_limit integer,p_monthly_limit integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  d date := (pg_catalog.now() at time zone 'UTC')::date;
  daily_used bigint;
  monthly_used bigint;
begin
  if p_kind is null or p_kind not in ('makeover','advice') or p_daily_limit is null
    or p_monthly_limit is null or p_daily_limit <= 0 or p_monthly_limit <= 0 then
    return false;
  end if;
  -- Serialize all admission decisions for the same operation across workers.
  perform pg_catalog.pg_advisory_xact_lock(182746, case when p_kind='makeover' then 1 else 2 end);
  select coalesce(sum(attempts),0) into daily_used
    from public.mia_durable_attempt_daily where kind=p_kind and day_utc=d;
  select coalesce(sum(attempts),0) into monthly_used
    from public.mia_durable_attempt_daily where kind=p_kind
    and day_utc >= pg_catalog.date_trunc('month',d::timestamp)::date
    and day_utc <= d;
  if daily_used>=p_daily_limit or monthly_used>=p_monthly_limit then return false; end if;
  insert into public.mia_durable_attempt_daily(day_utc,kind,attempts)
    values(d,p_kind,1)
    on conflict(day_utc,kind) do update set attempts=public.mia_durable_attempt_daily.attempts+1;
  return true;
end;
$$;
revoke all on function public.mia_claim_durable_attempt(text,integer,integer) from public, anon, authenticated;
grant execute on function public.mia_claim_durable_attempt(text,integer,integer) to service_role;
commit;
