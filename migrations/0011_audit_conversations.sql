-- Links a sealed audit to the chat conversation it belongs to, so a signed-in user
-- can reopen a conversation. History is rebuilt from the audits themselves: there is
-- no second copy of the content, and audit expiry, deletion and account purge apply.
-- Null for audits written before this migration and by callers without a conversation.
alter table conversation_audits add column if not exists conversation_id text;
alter table conversation_audits add column if not exists surface text;
alter table conversation_audits add column if not exists variant text;
create index if not exists conversation_audits_conversation_idx
  on conversation_audits (user_id, conversation_id, created_at)
  where conversation_id is not null;
