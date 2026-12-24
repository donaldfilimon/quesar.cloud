-- Experiments: one prompt run against several agents, stored like other studio documents.
alter table studio_documents drop constraint if exists studio_documents_kind_check;
alter table studio_documents add constraint studio_documents_kind_check
  check (kind in ('agent', 'interface', 'artifact', 'project', 'experiment'));

-- Read-only API keys. Only a SHA-256 of the key is kept (it carries 256 random bits,
-- so it needs no salt or stretching); the key itself is shown once and never stored.
create table if not exists api_keys (
  id text primary key,
  user_id text not null,
  name text not null,
  key_hash text not null unique,
  hint text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_used_at timestamptz
);
create index if not exists api_keys_user_idx on api_keys (user_id, created_at desc);
