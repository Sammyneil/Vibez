alter table public.vibez_x_verifier_state
  add column if not exists billed_resources jsonb not null default '{}'::jsonb;

create or replace function public.vibez_x_record_billable_resources(p_items jsonb)
returns numeric
language plpgsql
set search_path to 'public'
as $function$
declare
  current_day text := to_char(now() at time zone 'utc', 'YYYY-MM-DD');
  current_billed jsonb;
  item jsonb;
  resource_key text;
  resource_cost numeric;
  billable numeric := 0;
begin
  select coalesce(billed_resources, '{}'::jsonb)
    into current_billed
    from public.vibez_x_verifier_state
   where singleton = true
   for update;

  if not found then
    raise exception 'verifier state row missing';
  end if;

  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
    into current_billed
    from jsonb_each(current_billed)
   where key like current_day || ':%';

  for item in select value from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
  loop
    if coalesce(item->>'id', '') = '' or coalesce(item->>'kind', '') = '' then
      continue;
    end if;
    resource_key := current_day || ':' || (item->>'kind') || ':' || (item->>'id');
    if not (current_billed ? resource_key) then
      resource_cost := (item->>'cost')::numeric;
      billable := billable + resource_cost;
      current_billed := current_billed || jsonb_build_object(resource_key, true);
    end if;
  end loop;

  update public.vibez_x_verifier_state
     set billed_resources = current_billed,
         updated_at = now()
   where singleton = true;

  return billable;
end;
$function$;
