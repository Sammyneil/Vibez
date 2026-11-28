REVOKE ALL ON FUNCTION public.vibez_x_record_billable_resources(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vibez_x_record_billable_resources(jsonb) TO service_role;
