-- Self-contained regression; synthetic identities and transactions never persist.
do $verify$
declare
  reviewer uuid := gen_random_uuid();
  customer uuid := gen_random_uuid();
  req uuid := gen_random_uuid();
  tx text := '999999999999' || floor(random()*1000000000000)::bigint::text;
  blocked boolean;
  balance record;
begin
  if has_function_privilege('authenticated','public.mia_grant_apple_review_credits(uuid,text,text)','EXECUTE')
    or has_table_privilege('anon','public.mia_apple_review_accounts','SELECT')
    or has_table_privilege('service_role','public.mia_apple_review_accounts','INSERT')
    or not has_function_privilege('service_role','public.mia_grant_apple_review_credits(uuid,text,text)','EXECUTE') then
      raise exception 'Unsafe review grants';
  end if;
  begin
    insert into auth.users(id) values(reviewer),(customer);
    insert into public.mia_apple_review_accounts(user_id,expires_at) values(reviewer,now()+interval '1 hour');
    insert into public.mia_credit_accounts(user_id,free_credits,paid_credits) values(reviewer,3,0),(customer,3,0);
    if public.mia_grant_apple_review_credits(reviewer,'Sandbox',tx) <> 'review_granted' then raise exception 'Review grant failed'; end if;
    if public.mia_grant_apple_review_credits(reviewer,'Sandbox',tx) <> 'already_recorded' then raise exception 'Review replay failed'; end if;
    select * into balance from public.mia_get_or_create_credits(reviewer);
    if balance.free_credits<>3 or balance.paid_credits<>3 then raise exception 'Review display mismatch'; end if;
    if (select paid_credits from public.mia_credit_accounts where user_id=reviewer)<>0 then raise exception 'Sandbox leaked to paid credits'; end if;
    blocked:=false;
    begin
      perform public.mia_grant_apple_review_credits(customer,'Sandbox',tx||'1');
    exception when raise_exception then blocked:=true;
    end;
    if not blocked then raise exception 'Customer sandbox not blocked'; end if;
    blocked:=false;
    begin
      perform public.mia_grant_apple_production_credits(reviewer,'Production',tx);
    exception when raise_exception then blocked:=true;
    end;
    if not blocked then raise exception 'Reviewer production not blocked'; end if;
    if public.mia_reserve_credit(reviewer,req)<>'free' then raise exception 'Free credit priority failed'; end if;
    if not public.mia_finish_credit(reviewer,req,false) then raise exception 'Free refund failed'; end if;
    update public.mia_credit_accounts set free_credits=0 where user_id=reviewer;
    req:=gen_random_uuid();
    if public.mia_reserve_credit(reviewer,req)<>'review' then raise exception 'Review consumption failed'; end if;
    if not public.mia_finish_credit(reviewer,req,false) then raise exception 'Review refund failed'; end if;
    req:=gen_random_uuid();
    if public.mia_reserve_credit(reviewer,req)<>'review' then raise exception 'Review consumption failed'; end if;
    update public.mia_generation_requests set created_at=now()-interval '31 minutes' where request_id=req;
    if public.mia_reconcile_stale_credits(reviewer)<>1 then raise exception 'Review reconciliation failed'; end if;
    if (select test_credits from public.mia_apple_review_accounts where user_id=reviewer)<>3 then raise exception 'Review refund mismatch'; end if;
    if (select paid_credits from public.mia_credit_accounts where user_id=reviewer)<>0 then raise exception 'Review refund leaked'; end if;
    update public.mia_apple_review_accounts set expires_at=now()-interval '1 second' where user_id=reviewer;
    if public.mia_reserve_credit(reviewer,gen_random_uuid())<>'insufficient' then raise exception 'Expired review account can spend'; end if;
    if public.mia_grant_apple_production_credits(customer,'Production',tx)<>'production_granted' then raise exception 'Normal production regression'; end if;
    if (select paid_credits from public.mia_credit_accounts where user_id=customer)<>3 then raise exception 'Normal production grant mismatch'; end if;
    raise exception using errcode='ZX001',message='rollback verified synthetic fixtures';
  exception when sqlstate 'ZX001' then
    null;
  end;
end;
$verify$;
