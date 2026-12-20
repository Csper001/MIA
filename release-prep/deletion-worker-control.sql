-- Dedicated cron credential is generated inside Vault; only the hash is stored for verification.
create table public.mia_deletion_worker_control (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  token_sha256 text not null check(token_sha256 ~ '^[a-f0-9]{64}$')
);
alter table public.mia_deletion_worker_control enable row level security;
revoke all on public.mia_deletion_worker_control from public, anon, authenticated;
grant select on public.mia_deletion_worker_control to service_role;
select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'mia_deletion_cron_secret');
insert into public.mia_deletion_worker_control(singleton,enabled,token_sha256)
select true,false,encode(extensions.digest(decrypted_secret,'sha256'),'hex') from vault.decrypted_secrets where name='mia_deletion_cron_secret';

-- Optional explicit emergency disable: update public.mia_deletion_worker_control set enabled=false where singleton;
-- No cron scheduling or activation is performed here.
