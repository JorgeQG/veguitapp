-- 0001_core.sql: tablas, estados, permisos y reglas base de Veguitapp.
-- Montos: enteros en pesos (_clp). Todo se escribe por funciones (0002).

-- Una función nueva nace cerrada: necesita su grant execute explícito.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

-- ── Constantes con espejo en packages/shared ─────────────────────────────
create function public.app_tz() returns text language sql immutable as $$ select 'America/Santiago' $$;
create function public.box_max_grams() returns integer language sql immutable as $$ select 15000 $$;
create function public.checkout_hold_minutes() returns integer language sql immutable as $$ select 30 $$;

create function public.boxes_for_grams(grams bigint) returns integer language sql immutable as $$
  select greatest(1, ceil(grams::numeric / public.box_max_grams()))::integer
$$;

-- ── Perfiles ─────────────────────────────────────────────────────────────
create type public.app_role as enum ('client', 'packer', 'driver', 'admin');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'client',
  full_name text,
  phone text,
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- El rol nunca se toma de los metadatos: los escribe el propio usuario.
  insert into public.profiles (id, full_name) values (new.id, new.raw_user_meta_data ->> 'full_name');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.auth_role() returns public.app_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

-- ── Configuración del negocio ────────────────────────────────────────────
create table public.settings (
  id boolean primary key default true check (id),
  cutoff_time time not null default '20:00',
  grace_minutes integer not null default 15 check (grace_minutes between 0 and 120),
  delivery_weekdays smallint[] not null default '{1,2,3,4,5,6}',
  min_order_clp integer not null default 15000 check (min_order_clp >= 0),
  free_delivery_from_clp integer check (free_delivery_from_clp > 0),
  depot_name text not null default 'La Vega Central',
  depot_lat double precision not null default -33.4297,
  depot_lng double precision not null default -70.6498,
  -- Pago simulado, cierre adelantado y salida antes de la fecha. En producción va apagado.
  test_mode boolean not null default false
);
insert into public.settings default values;

create table public.no_delivery_dates (day date primary key, reason text not null);

create table public.communes (
  code text primary key,
  name text not null,
  active boolean not null default false,
  delivery_fee_clp integer not null default 0 check (delivery_fee_clp between 0 and 100000),
  lat double precision not null,
  lng double precision not null
);

-- ── Catálogo ─────────────────────────────────────────────────────────────
create table public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 2 and 60),
  category text not null check (category in ('verduras', 'frutas', 'hierbas', 'despensa')),
  unit_label text not null,
  price_clp integer not null check (price_clp between 1 and 1000000),
  weight_g integer not null check (weight_g between 1 and 30000),
  available boolean not null default true,
  sort integer not null default 100
);

-- ── Pedidos ──────────────────────────────────────────────────────────────
create type public.order_status as enum (
  'pending_payment', 'expired', 'paid', 'to_pack', 'packed',
  'on_route', 'delivered', 'delivery_failed', 'cancelled'
);

create function public.order_transition_allowed(from_status public.order_status, to_status public.order_status)
returns boolean language sql immutable as $$
  select case from_status
    when 'pending_payment' then to_status in ('paid', 'expired', 'cancelled')
    when 'paid'            then to_status in ('to_pack', 'cancelled')
    when 'to_pack'         then to_status in ('packed')
    when 'packed'          then to_status in ('on_route')
    when 'on_route'        then to_status in ('delivered', 'delivery_failed')
    else false
  end
$$;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number integer generated always as identity (start with 1001) unique,
  client_id uuid not null references public.profiles (id),
  status public.order_status not null default 'pending_payment',
  delivery_date date not null,
  contact_name text not null check (char_length(contact_name) between 2 and 80),
  contact_phone text not null check (contact_phone ~ '^\+569[0-9]{8}$'),
  commune_code text not null references public.communes (code),
  address_line text not null check (char_length(address_line) between 4 and 120),
  address_extra text check (char_length(address_extra) <= 80),
  delivery_notes text check (char_length(delivery_notes) <= 200),
  lat double precision not null check (lat between -56 and -17),
  lng double precision not null check (lng between -76 and -66),
  allow_substitutions boolean not null default false,
  subtotal_clp integer not null check (subtotal_clp > 0),
  delivery_fee_clp integer not null check (delivery_fee_clp >= 0),
  total_clp integer not null check (total_clp = subtotal_clp + delivery_fee_clp),
  weight_g integer not null check (weight_g > 0),
  box_count integer not null check (box_count > 0),
  payment_deadline timestamptz not null,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  packed_at timestamptz,
  delivered_at timestamptz,
  failure_reason text
);
create index orders_client_idx on public.orders (client_id, created_at desc);
create index orders_day_idx on public.orders (delivery_date, status);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid not null references public.products (id),
  product_name text not null,
  unit_label text not null,
  unit_price_clp integer not null check (unit_price_clp > 0),
  qty integer not null check (qty between 1 and 50),
  -- Lo que hizo el armador: null = todavía sin revisar.
  picked_qty integer check (picked_qty between 0 and qty),
  substitute_product_id uuid references public.products (id),
  substitute_name text,
  substitute_price_clp integer,
  unique (order_id, product_id)
);

-- Congelado: dinero, fecha, dueño. Y ningún salto de estado fuera de la lista.
create function public.guard_order() returns trigger language plpgsql set search_path = public as $$
begin
  if new.status is distinct from old.status and not public.order_transition_allowed(old.status, new.status) then
    raise exception 'El pedido no puede pasar de % a %', old.status, new.status;
  end if;
  if (new.client_id, new.subtotal_clp, new.delivery_fee_clp, new.total_clp, new.delivery_date, new.box_count)
     is distinct from
     (old.client_id, old.subtotal_clp, old.delivery_fee_clp, old.total_clp, old.delivery_date, old.box_count) then
    raise exception 'Los montos y la fecha del pedido no cambian después de creado';
  end if;
  return new;
end $$;
create trigger orders_guard before update on public.orders for each row execute function public.guard_order();

-- ── Dinero que entra y sale ──────────────────────────────────────────────
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  provider text not null check (provider in ('mercadopago', 'simulated')),
  provider_payment_id text not null,
  amount_clp integer not null check (amount_clp > 0),
  -- 'stray': llegó tarde, repetido o con otro monto. No confirma nada y se devuelve.
  outcome text not null check (outcome in ('confirmed', 'stray')),
  created_at timestamptz not null default now(),
  unique (provider, provider_payment_id)
);
create unique index payments_one_confirmed on public.payments (order_id) where outcome = 'confirmed';

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id),
  amount_clp integer not null check (amount_clp > 0),
  reason text not null check (reason in ('cancelled', 'missing_items', 'stray_payment')),
  payment_id uuid references public.payments (id),
  status text not null default 'pending' check (status in ('pending', 'done')),
  created_at timestamptz not null default now()
);
create unique index refunds_once on public.refunds (order_id, reason) where reason <> 'stray_payment';

-- ── Día, cajas, camiones y rutas ─────────────────────────────────────────
create table public.closed_days (day date primary key, closed_at timestamptz not null default now());

create table public.boxes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  box_index integer not null check (box_index > 0),
  token uuid not null unique default gen_random_uuid(),
  -- Respaldo para escribir a mano si el QR se mojó o se rompió.
  short_code text not null unique,
  printed_vehicle_id uuid,
  printed_position integer,
  packed_at timestamptz,
  packed_by uuid references public.profiles (id),
  delivered_at timestamptz,
  delivered_by uuid references public.profiles (id),
  unique (order_id, box_index)
);

create table public.box_scans (
  id bigint generated always as identity primary key,
  box_id uuid not null references public.boxes (id) on delete cascade,
  kind text not null check (kind in ('packed', 'delivered')),
  scanned_by uuid not null references public.profiles (id),
  scanned_at timestamptz not null default now(),
  photo_path text,
  lat double precision,
  lng double precision,
  unique (box_id, kind)
);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  driver_id uuid unique references public.profiles (id),
  capacity_boxes integer not null check (capacity_boxes between 1 and 500),
  active boolean not null default true
);

create table public.routes (
  id uuid primary key default gen_random_uuid(),
  delivery_date date not null,
  vehicle_id uuid not null references public.vehicles (id),
  driver_id uuid not null references public.profiles (id),
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'finished')),
  distance_m integer not null default 0,
  duration_min integer not null default 0,
  started_at timestamptz,
  finished_at timestamptz,
  unique (delivery_date, vehicle_id)
);
create unique index routes_one_live_per_driver on public.routes (driver_id) where status = 'in_progress';

create table public.route_stops (
  route_id uuid not null references public.routes (id) on delete cascade,
  order_id uuid not null unique references public.orders (id),
  position integer not null check (position > 0),
  primary key (route_id, position)
);

create table public.driver_positions (
  id bigint generated always as identity primary key,
  route_id uuid not null references public.routes (id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  accuracy_m double precision,
  recorded_at timestamptz not null default now()
);
create index driver_positions_route_idx on public.driver_positions (route_id, recorded_at desc);

-- ── Permisos: RLS en todo; por la API solo se lee lo que tiene política ──
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

grant select on public.products, public.communes to anon, authenticated;
create policy products_public on public.products for select to anon, authenticated using (true);
create policy communes_public on public.communes for select to anon, authenticated using (true);

grant select on public.profiles, public.orders, public.order_items to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.auth_role() = 'admin');
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy orders_read on public.orders for select to authenticated
  using (client_id = auth.uid() or public.auth_role() = 'admin');
create policy order_items_read on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id
                 and (o.client_id = auth.uid() or public.auth_role() = 'admin')));
grant execute on function public.auth_role() to authenticated;
grant execute on function public.app_tz() to anon, authenticated;
