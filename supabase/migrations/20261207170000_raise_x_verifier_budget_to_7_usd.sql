-- Raise the shared X verifier spend ceiling from $4.75 to $7.00.
-- Preserve spent_usd: this changes only the atomic cap and does not reset the ledger.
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
     and spent_usd + p_usd <= 7.00;
  get diagnostics changed = row_count;
  return changed = 1;
end;
$$;
revoke all on function public.vibez_x_charge(numeric) from public, anon, authenticated;
grant execute on function public.vibez_x_charge(numeric) to service_role;
