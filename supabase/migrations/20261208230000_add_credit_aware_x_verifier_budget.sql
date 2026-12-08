-- Maintain a separate spend counter for the currently allocated X credit budget.
-- Lifetime spend remains intact; this starts the new $1.20 allocation at zero,
-- retaining $0.30 (20%) of the reported $1.50 external balance as a reserve.
alter table public.vibez_x_verifier_state
  add column if not exists budget_spent_usd numeric(12,4) not null default 0;

create or replace function public.vibez_x_charge(p_usd numeric, p_budget_usd numeric)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare changed integer;
begin
  if p_usd is null or p_budget_usd is null or p_budget_usd <= 0 then
    return false;
  end if;

  update public.vibez_x_verifier_state
     set spent_usd = spent_usd + p_usd,
         budget_spent_usd = budget_spent_usd + p_usd,
         updated_at = now()
   where singleton = true
     and spent_usd + p_usd >= 0
     and budget_spent_usd + p_usd >= 0
     and budget_spent_usd + p_usd <= p_budget_usd;

  get diagnostics changed = row_count;
  return changed = 1;
end;
$$;

revoke all on function public.vibez_x_charge(numeric, numeric) from public, anon, authenticated;
grant execute on function public.vibez_x_charge(numeric, numeric) to service_role;
