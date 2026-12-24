-- Fotos de respaldo del QR dentro de la base: en Vercel el disco no se conserva.
create table public.scan_photos (
  path text primary key check (path ~ '^[0-9a-f-]{36}\.jpg$'),
  data_base64 text not null check (length(data_base64) <= 900000),
  created_at timestamptz not null default now()
);
alter table public.scan_photos enable row level security;
revoke all on public.scan_photos from anon, authenticated;

-- Solo quien hizo el escaneo guarda su foto, una vez, y solo si el escaneo quedó registrado.
create function public.save_scan_photo(p_path text, p_data text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_role('packer', 'driver');
  if not exists (select 1 from public.box_scans where photo_path = p_path and scanned_by = auth.uid()) then return false; end if;
  insert into public.scan_photos (path, data_base64) values (p_path, p_data) on conflict do nothing;
  return true;
end $$;

create function public.admin_scan_photo(p_path text) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_role('admin');
  return (select data_base64 from public.scan_photos where path = p_path);
end $$;

grant execute on function public.save_scan_photo(text, text), public.admin_scan_photo(text) to authenticated;
