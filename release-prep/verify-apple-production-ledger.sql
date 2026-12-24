-- Manual regression: service role, existing test accounts, all writes rolled back.\n-- Requires at least two existing credit accounts. No committed synthetic purchases.\nbegin;
set local role service_role;
do $test$
declare
  u uuid; v uuid; before_credits integer; after_credits integer;
  tx text := '991' || replace(extract(epoch from clock_timestamp())::text,'.','');
  s text; rejected boolean;
begin
  select user_id, paid_credits into strict u,before_credits
    from public.mia_credit_accounts order by user_id limit 1 for update;
  select user_id into strict v from public.mia_credit_accounts where user_id<>u limit 1;
  rejected := false;
  begin
    perform public.mia_grant_apple_production_credits(u,'Sandbox',tx);
  exception when raise_exception then rejected := true;
  end;
  if not rejected then raise exception 'Sandbox was accepted'; end if;
  s := public.mia_grant_apple_production_credits(u,'Production',tx);
  if s is distinct from 'production_granted' then raise exception 'Initial grant failed'; end if;
  s := public.mia_grant_apple_production_credits(u,'Production',tx);
  if s is distinct from 'already_recorded' then raise exception 'Retry failed'; end if;
  rejected := false;
  begin
    perform public.mia_grant_apple_production_credits(v,'Production',tx);
  exception when raise_exception then rejected := true;
  end;
  if not rejected then raise exception 'Cross-account replay was accepted'; end if;
  select paid_credits into strict after_credits from public.mia_credit_accounts where user_id=u;
  if after_credits <> before_credits+3 then raise exception 'Incorrect credit grant'; end if;
  if (select count(*) from public.mia_apple_production_purchases where transaction_id=tx) <> 1
    then raise exception 'Incorrect ledger count'; end if;
end $test$;
rollback;
