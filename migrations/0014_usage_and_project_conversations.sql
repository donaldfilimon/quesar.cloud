-- What a model call cost, as the provider reported it. Null when it was not reported
-- and for audits written before this migration: unknown is never stored as zero.
alter table conversation_audits add column if not exists input_tokens integer;
alter table conversation_audits add column if not exists output_tokens integer;
alter table conversation_audits add column if not exists duration_ms integer;

-- The project a conversation is filed under, the same on each of its audits.
alter table conversation_audits add column if not exists project_id text
  references studio_documents (id) on delete set null;
create index if not exists conversation_audits_project_idx
  on conversation_audits (project_id) where project_id is not null;
