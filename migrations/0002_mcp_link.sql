-- Encrypted PikPak session for the Grok connector.
-- The secret that decrypts `payload` is never stored; only its hash is.
create table if not exists mcp_link (
  id text primary key,
  secret_hash text not null,
  payload text not null,
  updated_at timestamptz not null default now()
);

