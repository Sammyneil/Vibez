-- Secure, X-session-owned airdrop drafts. Sensitive form fields are application-encrypted.
create table if not exists public.vibez_airdrop_drafts (
  x_user_id text primary key,
  draft_ciphertext text not null,
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null
);

alter table public.vibez_airdrop_drafts enable row level security;
revoke all on table public.vibez_airdrop_drafts from public, anon, authenticated;
grant select, insert, update, delete on table public.vibez_airdrop_drafts to service_role;

create index if not exists vibez_airdrop_drafts_expires_at_idx
  on public.vibez_airdrop_drafts (expires_at);
