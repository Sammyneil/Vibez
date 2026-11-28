create table if not exists public.x_oauth_sessions (
 session_hash text primary key check (session_hash ~ '^[a-f0-9]{64}$'),
 token_ciphertext text not null,
 x_user_id text not null,
 x_username text not null,
 expires_at timestamptz not null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.x_oauth_sessions enable row level security;
revoke all on table public.x_oauth_sessions from public, anon, authenticated;
grant all on table public.x_oauth_sessions to service_role;
alter table public.airdrop_entries
 add column if not exists x_user_id text,
 add column if not exists x_username text,
 add column if not exists x_follow_verified boolean not null default false,
 add column if not exists x_like_verified boolean not null default false,
 add column if not exists x_repost_verified boolean not null default false;
