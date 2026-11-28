create unique index if not exists airdrop_entries_x_user_id_uidx
  on public.airdrop_entries (x_user_id)
  where x_user_id is not null;
