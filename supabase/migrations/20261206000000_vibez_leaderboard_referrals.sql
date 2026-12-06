-- Persistent, identity-bound VIBEZ leaderboard referrals.
-- Apply through Supabase migrations after isolated database validation.
alter table public.airdrop_entries
  add column if not exists referral_code text;

create table if not exists public.vibez_referrals (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  referrer_x_user_id text not null,
  referred_x_user_id text not null unique,
  created_at timestamptz not null default pg_catalog.now(),
  constraint vibez_referrals_not_self check (referrer_x_user_id <> referred_x_user_id)
);
create index if not exists vibez_referrals_referrer_idx
  on public.vibez_referrals (referrer_x_user_id, created_at);
alter table public.vibez_referrals enable row level security;
revoke all on public.vibez_referrals from anon, authenticated;
grant select, insert, update, delete on public.vibez_referrals to service_role;

create or replace function public.vibez_register_referral(
  p_referred_x_user_id text,
  p_referrer_username text
) returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_referrer_id text;
begin
  if p_referred_x_user_id is null or p_referrer_username is null
     or p_referred_x_user_id = '' or p_referrer_username !~ '^[A-Za-z0-9_]{1,15}
    return false;
  end if;

  select e.x_user_id into v_referrer_id
  from public.airdrop_entries as e
  where pg_catalog.lower(e.x_username) = pg_catalog.lower(p_referrer_username)
    and e.x_follow_verified = true
    and e.x_like_verified = true
    and e.x_repost_verified = true
  order by e.created_at asc
  limit 1;

  if v_referrer_id is null or v_referrer_id = p_referred_x_user_id then
    return false;
  end if;

  insert into public.vibez_referrals(referrer_x_user_id, referred_x_user_id)
  select v_referrer_id, p_referred_x_user_id
  where exists (
    select 1 from public.airdrop_entries e
    where e.x_user_id = p_referred_x_user_id
      and e.x_follow_verified = true
      and e.x_like_verified = true
      and e.x_repost_verified = true
  )
  on conflict (referred_x_user_id) do nothing;

  return found;
end;
$$;
revoke all on function public.vibez_register_referral(text,text) from public, anon, authenticated;
grant execute on function public.vibez_register_referral(text,text) to service_role;
 then
    return false;
  end if;

  select e.x_user_id into v_referrer_id
  from public.airdrop_entries as e
  where pg_catalog.lower(e.x_username) = pg_catalog.lower(p_referrer_username)
    and e.x_follow_verified = true
    and e.x_like_verified = true
    and e.x_repost_verified = true
  order by e.created_at asc
  limit 1;

  if v_referrer_id is null or v_referrer_id = p_referred_x_user_id then
    return false;
  end if;

  insert into public.vibez_referrals(referrer_x_user_id, referred_x_user_id)
  select v_referrer_id, p_referred_x_user_id
  where exists (
    select 1 from public.airdrop_entries e
    where e.x_user_id = p_referred_x_user_id
      and e.x_follow_verified = true
      and e.x_like_verified = true
      and e.x_repost_verified = true
  )
  on conflict (referred_x_user_id) do nothing;

  return found;
end;
$$;
revoke all on function public.vibez_register_referral(text,text) from public, anon, authenticated;
grant execute on function public.vibez_register_referral(text,text) to service_role;
