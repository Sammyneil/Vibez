create or replace function public.vibez_x_set_cache_entry(p_field text, p_key text, p_value jsonb)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
begin
  if p_field not in ('lists', 'comments', 'done') then
    raise exception 'invalid cache field';
  end if;
  update public.vibez_x_verifier_state
     set lists = case when p_field = 'lists' then jsonb_set(lists, array[p_key], p_value, true) else lists end,
         comments = case when p_field = 'comments' then jsonb_set(comments, array[p_key], p_value, true) else comments end,
         done = case when p_field = 'done' then jsonb_set(done, array[p_key], p_value, true) else done end,
         updated_at = now()
   where singleton = true;
  return found;
end;
$$;
revoke all on function public.vibez_x_set_cache_entry(text,text,jsonb) from public, anon, authenticated;
grant execute on function public.vibez_x_set_cache_entry(text,text,jsonb) to service_role;

create or replace function public.vibez_x_consume_ip(p_ip_hash text, p_now_ms bigint)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  current_hits jsonb;
  recent_hits jsonb;
  hit_count integer;
begin
  select coalesce(ip_hits -> p_ip_hash, '[]'::jsonb)
    into current_hits
    from public.vibez_x_verifier_state
   where singleton = true
   for update;

  if not found then
    raise exception 'verifier state row missing';
  end if;

  select coalesce(jsonb_agg(value), '[]'::jsonb), count(*)
    into recent_hits, hit_count
    from jsonb_array_elements(current_hits) as entries(value)
   where (value #>> '{}')::bigint > p_now_ms - 3600000;

  if hit_count >= 40 then
    update public.vibez_x_verifier_state
       set ip_hits = jsonb_set(ip_hits, array[p_ip_hash], recent_hits, true),
           updated_at = now()
     where singleton = true;
    return false;
  end if;

  update public.vibez_x_verifier_state
     set ip_hits = jsonb_set(ip_hits, array[p_ip_hash], recent_hits || to_jsonb(p_now_ms), true),
         updated_at = now()
   where singleton = true;
  return true;
end;
$$;
revoke all on function public.vibez_x_consume_ip(text,bigint) from public, anon, authenticated;
grant execute on function public.vibez_x_consume_ip(text,bigint) to service_role;
