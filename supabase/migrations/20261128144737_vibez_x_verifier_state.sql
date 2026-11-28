-- Persistent shared X-verification cache and atomic spend ledger for Vercel functions.
create table if not exists public.vibez_x_verifier_state (
  singleton boolean primary key default true check (singleton),
  spent_usd numeric(10,4) not null default 0,
  account_id text not null default '',
  lists jsonb not null default '{}'::jsonb,
  comments jsonb not null default '{}'::jsonb,
  done jsonb not null default '{}'::jsonb,
  ip_hits jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.vibez_x_verifier_state enable row level security;
revoke all on public.vibez_x_verifier_state from anon, authenticated, public;
grant all on public.vibez_x_verifier_state to service_role;
insert into public.vibez_x_verifier_state(singleton) values (true) on conflict (singleton) do nothing;

create or replace function public.vibez_x_charge(p_usd numeric)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare changed integer;
begin
  update public.vibez_x_verifier_state
     set spent_usd = spent_usd + p_usd, updated_at = now()
   where singleton = true
     and spent_usd + p_usd >= 0
     and spent_usd + p_usd <= 4.75;
  get diagnostics changed = row_count;
  return changed = 1;
end;
$$;
revoke all on function public.vibez_x_charge(numeric) from public, anon, authenticated;
grant execute on function public.vibez_x_charge(numeric) to service_role;
