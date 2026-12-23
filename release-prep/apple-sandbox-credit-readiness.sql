-- Isolated Mia test database only. Never apply to production.
-- Applied in Supabase as sandbox_credit_balance_readiness on 2026-12-23.
-- Migration history is authoritative; do not re-run against an already migrated database.
begin;
create function public.mia_get_or_create_credits(p_user_id uuid)
returns table(free_credits integer, paid_credits integer)
language plpgsql security invoker set search_path='' as $$
begin
  insert into public.mia_credit_accounts(user_id) values(p_user_id) on conflict(user_id) do nothing;
  return query select c.free_credits,c.paid_credits from public.mia_credit_accounts c where c.user_id=p_user_id;
end; $$;
create function public.mia_reconcile_stale_credits(p_user_id uuid)
returns integer language plpgsql security invoker set search_path='' as $$
declare rec record; fixed integer:=0;
begin
  for rec in select r.request_id,r.credit_type,
    exists(select 1 from public.mia_saved_makeovers s where s.request_id=r.request_id and s.user_id=r.user_id) as has_image
    from public.mia_generation_requests r where r.user_id=p_user_id and r.status='reserved'
      and r.created_at < now()-interval '30 minutes' for update of r skip locked
  loop
    if rec.has_image then
      update public.mia_generation_requests set status='completed' where request_id=rec.request_id and status='reserved';
    else
      update public.mia_generation_requests set status='refunded' where request_id=rec.request_id and status='reserved';
      if rec.credit_type='free' then
        update public.mia_credit_accounts set free_credits=free_credits+1 where user_id=p_user_id;
      else
        update public.mia_credit_accounts set paid_credits=paid_credits+1 where user_id=p_user_id;
      end if;
    end if;
    fixed:=fixed+1;
  end loop;
  return fixed;
end; $$;
revoke all on function public.mia_get_or_create_credits(uuid),public.mia_reconcile_stale_credits(uuid) from public,anon,authenticated;
grant execute on function public.mia_get_or_create_credits(uuid),public.mia_reconcile_stale_credits(uuid) to service_role;
commit;
