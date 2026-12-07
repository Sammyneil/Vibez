-- Require and persist verification for the second official Vibez airdrop post.
alter table public.airdrop_entries
  add column if not exists comment_url2 text,
  add column if not exists x_like2_verified boolean not null default false,
  add column if not exists x_repost2_verified boolean not null default false,
  add column if not exists x_comment2_verified boolean not null default false;
