-- The Rust server keeps a workspace connection's OAuth flow in auth_flows. It
-- has its own kind, so a sign-in callback can never consume one.
alter table auth_flows drop constraint if exists auth_flows_kind_check;
alter table auth_flows add constraint auth_flows_kind_check
  check (kind in ('oauth', 'passkey_register', 'passkey_authenticate', 'workspace_oauth'));
