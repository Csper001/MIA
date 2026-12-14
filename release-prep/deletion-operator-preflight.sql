-- OPERATOR READ-ONLY PREFLIGHT. Use only after the reviewed queue migration
-- has been installed in the isolated test database. No DELETE/UPDATE statements.
-- Run inside the restricted Supabase SQL editor, never in a customer-facing client.
-- Output contains account UUIDs; keep it inside the admin environment.
select
  q.user_id,
  q.requested_at,
  (select count(*) from public.mia_active_makeovers a
    where a.user_id=q.user_id) as active_makeovers,
  (select count(*) from public.mia_generation_requests g
    where g.user_id=q.user_id and g.status='reserved') as reserved_credits,
  (select count(*) from public.mia_saved_makeovers m
    where m.user_id=q.user_id) as saved_makeovers,
  (select count(*) from storage.objects o
    where o.bucket_id='mia-makeovers'
      and split_part(o.name,'/',1)=q.user_id::text) as stored_objects,
  (select count(*) from public.mia_stripe_purchases p
    where p.user_id=q.user_id) as stripe_purchase_records,
  coalesce((select c.paid_credits from public.mia_credit_accounts c
    where c.user_id=q.user_id),0) as remaining_paid_credits
from public.mia_account_deletion_requests q
order by q.requested_at;
