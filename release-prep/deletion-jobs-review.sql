-- Staging only. Apply deletion-queue-review.sql first in an isolated test project.
-- Never enable the scheduled worker or public account flags until acceptance tests pass.
begin;
create table public.mia_deletion_jobs (
  job_id uuid primary key default gen_random_uuid(),
  user_id uuid unique, -- no FK: notification survives verified auth removal
  requested_at timestamptz not null,
  stage text not null default 'pending' check (stage in ('pending','prepared','ready','notify','done')),
  recipient text,
  lease_token uuid,
  lease_until timestamptz,
  next_attempt_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts>=0),
  last_error text,
  completed_at timestamptz,
  check ((stage='done' and user_id is null and recipient is null and completed_at is not null) or
         (stage<>'done' and user_id is not null and completed_at is null)),
  check (stage='pending' or stage='done' or recipient is not null)
);
alter table public.mia_deletion_jobs enable row level security;
revoke all on public.mia_deletion_jobs from public, anon, authenticated;
grant select,insert,update on public.mia_deletion_jobs to service_role;
create index mia_deletion_jobs_due on public.mia_deletion_jobs(next_attempt_at) where stage<>'done';

-- Claims are only derived from authenticated requests, never caller-supplied user IDs.
create function public.mia_delete_claim()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare j public.mia_deletion_jobs%rowtype;
begin
  insert into public.mia_deletion_jobs(user_id,requested_at)
  select user_id,requested_at from public.mia_account_deletion_requests
  on conflict(user_id) do nothing;
  select * into j from public.mia_deletion_jobs
  where stage<>'done' and next_attempt_at<=now()
    and (lease_until is null or lease_until<now())
  order by requested_at limit 1 for update skip locked;
  if not found then return null; end if;
  update public.mia_deletion_jobs set lease_token=gen_random_uuid(),lease_until=now()+interval '15 minutes',
    attempts=attempts+1 where job_id=j.job_id returning * into j;
  return jsonb_build_object('job_id',j.job_id,'user_id',j.user_id,'stage',j.stage,
    'recipient',j.recipient,'lease_token',j.lease_token);
end;
$$;
-- Preflight reads Storage metadata but NEVER removes it via SQL.
create function public.mia_delete_preflight(p_job uuid,p_token uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare j public.mia_deletion_jobs%rowtype; u uuid; pre text; paths jsonb;
begin
  select * into j from public.mia_deletion_jobs where job_id=p_job and lease_token=p_token
    and lease_until>now() and stage in ('pending','prepared','ready','notify') for update;
  if not found then return null; end if;
  u:=j.user_id; pre:=u::text||'/';
  -- Keep existing in-flight/credit and billing protections. Locks serialize
  -- against the existing request/active-work guard.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,837492));
  if exists(select 1 from public.mia_active_makeovers where user_id=u)
     or exists(select 1 from public.mia_generation_requests where user_id=u and status='reserved')
     then return jsonb_build_object('blocked','active_work'); end if;
  if exists(select 1 from public.mia_stripe_purchases where user_id=u)
     or exists(select 1 from public.mia_credit_accounts where user_id=u and paid_credits>0)
     then return jsonb_build_object('blocked','billing_hold'); end if;
  -- No cross-user or unexpected storage paths may be removed.
  if exists(select 1 from public.mia_saved_makeovers where user_id=u and left(storage_path,length(pre))<>pre)
     or exists(select 1 from public.mia_saved_makeovers where user_id<>u and left(storage_path,length(pre))=pre)
     or exists(select 1 from storage.objects where owner_id=u::text and (bucket_id<>'mia-makeovers' or left(name,length(pre))<>pre))
     then return jsonb_build_object('blocked','storage_scope'); end if;
  select coalesce(jsonb_agg(name),'[]'::jsonb) into paths from
    (select name from storage.objects where bucket_id='mia-makeovers'
     and left(name,length(pre))=pre order by name limit 100) s;
  return jsonb_build_object('has_request',exists(select 1 from public.mia_account_deletion_requests where user_id=u),
    'paths',paths,'remaining_data',exists(select 1 from public.mia_credit_accounts where user_id=u)
      or exists(select 1 from public.mia_generation_requests where user_id=u)
      or exists(select 1 from public.mia_saved_makeovers where user_id=u)
      or exists(select 1 from public.mia_mobile_test_allowance where user_id=u)
      or exists(select 1 from public.mia_purchase_interest where user_id=u)
      or exists(select 1 from public.mia_account_deletion_requests where user_id=u));
end;
$$;
-- Persist a verified email before removing auth, and retain it only until
-- the completion notice is accepted. The worker must use Auth Admin to verify it.
create function public.mia_delete_progress(p_job uuid,p_token uuid,p_next text,p_recipient text default null)
returns boolean language plpgsql security invoker set search_path='' as $$
declare j public.mia_deletion_jobs%rowtype;
begin
  select * into j from public.mia_deletion_jobs where job_id=p_job and lease_token=p_token
    and lease_until>now() for update;
  if not found then return false; end if;
  if p_next='prepared' and j.stage='pending' and p_recipient is not null and length(p_recipient) between 3 and 320
     and exists(select 1 from public.mia_account_deletion_requests where user_id=j.user_id) then
    update public.mia_deletion_jobs set stage='prepared',recipient=p_recipient where job_id=p_job;
  elsif p_next='ready' and j.stage='prepared'
     and exists(select 1 from public.mia_account_deletion_requests where user_id=j.user_id) then
    update public.mia_deletion_jobs set stage='ready' where job_id=p_job;
  elsif p_next='notify' and j.stage='ready' and
    not exists(select 1 from public.mia_account_deletion_requests where user_id=j.user_id) then
    update public.mia_deletion_jobs set stage='notify' where job_id=p_job;
  elsif p_next='done' and j.stage='notify' then
    update public.mia_deletion_jobs set stage='done',user_id=null,recipient=null,lease_token=null,
      lease_until=null,last_error=null,completed_at=now() where job_id=p_job;
  else return false;
  end if;
  return true;
end;
$$;
create function public.mia_delete_release(p_job uuid,p_token uuid,p_error text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  update public.mia_deletion_jobs set lease_token=null,lease_until=null,
    next_attempt_at=now()+interval '30 minutes',
    last_error=case when p_error in ('active_work','billing_hold','storage_scope','missing_request',
      'identity_unverified','concurrent_change','storage_failed','auth_failed','notify_failed','incomplete_removal','invalid_job','runtime_error')
      then p_error else 'runtime_error' end
  where job_id=p_job and lease_token=p_token and lease_until>now() and stage<>'done';
  return found;
end;
$$;
revoke all on function public.mia_delete_claim(), public.mia_delete_preflight(uuid,uuid),
  public.mia_delete_progress(uuid,uuid,text,text), public.mia_delete_release(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.mia_delete_claim(), public.mia_delete_preflight(uuid,uuid),
  public.mia_delete_progress(uuid,uuid,text,text), public.mia_delete_release(uuid,uuid,text) to service_role;
commit;
