-- 0002_functions.sql: todo lo que la app lee o escribe pasa por aquí.
-- Las funciones con "_" al inicio son internas: no tienen grant.

create function public._require_role(variadic allowed public.app_role[]) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not coalesce(public.auth_role() = any (allowed), false) then
    raise exception 'No tienes permiso para hacer esto' using errcode = '42501';
  end if;
end $$;

-- ── Fechas y cupo ────────────────────────────────────────────────────────
create function public._cutoff_at(p_day date) returns timestamptz
language sql stable security definer set search_path = public as $$
  select ((p_day - 1) + s.cutoff_time) at time zone public.app_tz() from public.settings s
$$;

create function public._free_boxes(p_day date) returns integer
language sql stable security definer set search_path = public as $$
  select (coalesce((select sum(capacity_boxes) from public.vehicles where active and driver_id is not null), 0)
        - coalesce((select sum(box_count) from public.orders where delivery_date = p_day
                    and status not in ('expired', 'cancelled')), 0))::integer
$$;

create function public._next_delivery_date(p_boxes integer default 1, p_now timestamptz default now()) returns date
language plpgsql stable security definer set search_path = public as $$
declare d date := (p_now at time zone public.app_tz())::date + 1;
begin
  for i in 1..30 loop
    if p_now < public._cutoff_at(d)
       and extract(isodow from d)::smallint = any ((select delivery_weekdays from public.settings)::smallint[])
       and not exists (select 1 from public.no_delivery_dates where day = d)
       and not exists (select 1 from public.closed_days where day = d)
       and public._free_boxes(d) >= p_boxes then
      return d;
    end if;
    d := d + 1;
  end loop;
  return null;
end $$;

-- ── Tienda ───────────────────────────────────────────────────────────────
create function public.get_shop() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'delivery_date', d.day,
    'cutoff_at', public._cutoff_at(d.day),
    'min_order_clp', s.min_order_clp,
    'free_delivery_from_clp', s.free_delivery_from_clp,
    'test_mode', s.test_mode,
    'products', (select coalesce(jsonb_agg(to_jsonb(p) order by p.sort, p.name), '[]') from public.products p),
    'communes', (select coalesce(jsonb_agg(to_jsonb(c) - 'active' order by c.name), '[]') from public.communes c where c.active))
  from public.settings s, (select public._next_delivery_date() as day) d
$$;

create function public.place_order(p_order jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  s public.settings; c public.communes; v_lines integer; v_found integer;
  v_subtotal bigint; v_grams bigint; v_boxes integer; v_fee integer; v_day date; v_id uuid;
begin
  perform public._require_role('client');
  select * into s from public.settings;
  select * into c from public.communes where code = p_order ->> 'commune_code' and active;
  if not found then raise exception 'Todavía no despachamos a esa comuna'; end if;

  select count(*), count(p.id), sum(p.price_clp::bigint * i.qty), sum(p.weight_g::bigint * i.qty)
    into v_lines, v_found, v_subtotal, v_grams
    from jsonb_to_recordset(p_order -> 'items') as i(product_id uuid, qty integer)
    left join public.products p on p.id = i.product_id and p.available;
  if v_lines = 0 then raise exception 'Tu carro está vacío'; end if;
  if v_found < v_lines then raise exception 'Un producto de tu carro ya no está disponible. Revísalo antes de pagar'; end if;
  if v_subtotal < s.min_order_clp then raise exception 'La compra mínima es de $%', replace(to_char(s.min_order_clp, 'FM999,999,999'), ',', '.'); end if;

  v_fee := case when v_subtotal >= s.free_delivery_from_clp then 0 else c.delivery_fee_clp end;
  v_boxes := public.boxes_for_grams(v_grams);
  -- Dos pedidos simultáneos no pueden tomar el último cupo.
  perform pg_advisory_xact_lock(hashtext('veguitapp_capacity'));
  v_day := public._next_delivery_date(v_boxes);
  if v_day is null then raise exception 'No quedan días de despacho con cupo para tu pedido'; end if;
  -- El cliente confirma la fecha que vio; si cambió mientras compraba, se le avisa.
  if v_day <> (p_order ->> 'expected_date')::date then
    raise exception 'La fecha de entrega cambió al %. Revisa y confirma de nuevo', to_char(v_day, 'DD-MM-YYYY') using errcode = 'P0002';
  end if;

  insert into public.orders (client_id, delivery_date, contact_name, contact_phone, commune_code, address_line,
      address_extra, delivery_notes, lat, lng, allow_substitutions, subtotal_clp, delivery_fee_clp, total_clp,
      weight_g, box_count, payment_deadline)
    values (auth.uid(), v_day, trim(p_order ->> 'contact_name'), p_order ->> 'contact_phone', c.code,
      trim(p_order ->> 'address_line'), nullif(trim(p_order ->> 'address_extra'), ''),
      nullif(trim(p_order ->> 'delivery_notes'), ''), (p_order ->> 'lat')::float8, (p_order ->> 'lng')::float8,
      coalesce((p_order ->> 'allow_substitutions')::boolean, false), v_subtotal, v_fee, v_subtotal + v_fee, v_grams, v_boxes,
      least(now() + make_interval(mins => public.checkout_hold_minutes()),
            public._cutoff_at(v_day) + make_interval(mins => s.grace_minutes)))
    returning id into v_id;
  insert into public.order_items (order_id, product_id, product_name, unit_label, unit_price_clp, qty)
    select v_id, p.id, p.name, p.unit_label, p.price_clp, i.qty
    from jsonb_to_recordset(p_order -> 'items') as i(product_id uuid, qty integer)
    join public.products p on p.id = i.product_id;
  return v_id;
end $$;

-- ── Pagos ────────────────────────────────────────────────────────────────
-- Idempotente por id de pago. La usa el servicio de pagos, nunca un usuario.
create function public.record_payment(p_order_id uuid, p_provider text, p_payment_id text, p_amount_clp integer) returns text
language plpgsql security definer set search_path = public as $$
declare o public.orders; v_outcome text; v_payment uuid;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'Pedido inexistente'; end if;
  select outcome into v_outcome from public.payments where provider = p_provider and provider_payment_id = p_payment_id;
  if found then return v_outcome; end if;

  v_outcome := case when o.status = 'pending_payment' and now() <= o.payment_deadline and p_amount_clp = o.total_clp
    and not exists (select 1 from public.closed_days where day = o.delivery_date) then 'confirmed' else 'stray' end;
  insert into public.payments (order_id, provider, provider_payment_id, amount_clp, outcome)
    values (o.id, p_provider, p_payment_id, p_amount_clp, v_outcome) returning id into v_payment;
  if v_outcome = 'confirmed' then
    update public.orders set status = 'paid', paid_at = now() where id = o.id;
  else
    insert into public.refunds (order_id, amount_clp, reason, payment_id) values (o.id, p_amount_clp, 'stray_payment', v_payment);
  end if;
  return v_outcome;
end $$;

create function public.simulate_payment(p_order_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if not (select test_mode from public.settings) then raise exception 'El pago simulado está apagado'; end if;
  select * into o from public.orders where id = p_order_id and client_id = auth.uid();
  if not found then raise exception 'No encontramos ese pedido'; end if;
  return public.record_payment(o.id, 'simulated', 'sim-' || o.id, o.total_clp);
end $$;

create function public.expire_orders() returns integer
language sql security definer set search_path = public as $$
  with e as (update public.orders set status = 'expired'
             where status = 'pending_payment' and payment_deadline < now() returning 1)
  select count(*)::integer from e
$$;

create function public.cancel_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order_id and client_id = auth.uid() for update;
  if not found then raise exception 'No encontramos ese pedido'; end if;
  if o.status not in ('pending_payment', 'paid') or now() >= public._cutoff_at(o.delivery_date)
     or exists (select 1 from public.closed_days where day = o.delivery_date) then
    raise exception 'Este pedido ya no se puede cancelar porque ya estamos comprando tus productos';
  end if;
  if o.status = 'paid' then
    insert into public.refunds (order_id, amount_clp, reason) values (o.id, o.total_clp, 'cancelled');
  end if;
  update public.orders set status = 'cancelled' where id = o.id;
end $$;

-- ── Lecturas del cliente ─────────────────────────────────────────────────
create function public._items_json(p_order_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('slug', p.slug) order by p.sort, p.name), '[]')
  from public.order_items i join public.products p on p.id = i.product_id where i.order_id = p_order_id
$$;

create function public.my_orders() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'number', number, 'status', status, 'delivery_date', delivery_date,
    'total_clp', total_clp, 'item_count', (select sum(qty) from public.order_items where order_id = o.id)) order by created_at desc), '[]')
  from public.orders o where client_id = auth.uid()
$$;

create function public.my_order(p_order_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare o public.orders; v_track jsonb;
begin
  select * into o from public.orders where id = p_order_id and client_id = auth.uid();
  if not found then return null; end if;
  -- El camión se ve solo con el pedido en ruta. Nunca salen direcciones ajenas, solo cuántas faltan.
  if o.status = 'on_route' then
    select jsonb_build_object('driver_name', split_part(p.full_name, ' ', 1), 'vehicle_name', v.name,
      'stops_before', (select count(*) from public.route_stops x join public.orders ox on ox.id = x.order_id
                       where x.route_id = r.id and x.position < st.position and ox.status = 'on_route'),
      'position', (select jsonb_build_object('lat', lat, 'lng', lng, 'recorded_at', recorded_at)
                   from public.driver_positions where route_id = r.id order by recorded_at desc, id desc limit 1))
      into v_track
      from public.route_stops st join public.routes r on r.id = st.route_id
      join public.vehicles v on v.id = r.vehicle_id join public.profiles p on p.id = r.driver_id
      where st.order_id = o.id;
  end if;
  return to_jsonb(o) - 'client_id' || jsonb_build_object(
    'commune_name', (select name from public.communes where code = o.commune_code),
    'items', public._items_json(o.id),
    'can_cancel', o.status in ('pending_payment', 'paid') and now() < public._cutoff_at(o.delivery_date)
      and not exists (select 1 from public.closed_days where day = o.delivery_date),
    'refunds', (select coalesce(jsonb_agg(jsonb_build_object('amount_clp', amount_clp, 'reason', reason, 'status', status)), '[]')
                from public.refunds where order_id = o.id),
    'tracking', v_track);
end $$;

-- ── Admin: el día ────────────────────────────────────────────────────────
create function public.admin_days() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_role('admin');
  return (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'orders', d.n, 'closed', c.day is not null) order by d.day desc), '[]')
    from (select delivery_date as day, count(*) as n from public.orders
          where status not in ('expired', 'cancelled', 'pending_payment') group by 1 order by 1 desc limit 14) d
    left join public.closed_days c using (day));
end $$;

create function public.admin_day(p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_role('admin');
  return jsonb_build_object(
    'day', p_day,
    'closed', exists (select 1 from public.closed_days where day = p_day),
    'cutoff_at', public._cutoff_at(p_day),
    'free_boxes', public._free_boxes(p_day),
    'depot', (select jsonb_build_object('name', depot_name, 'lat', depot_lat, 'lng', depot_lng) from public.settings),
    'orders', (select coalesce(jsonb_agg(to_jsonb(o) - 'client_id' || jsonb_build_object(
        'commune_name', c.name, 'items', public._items_json(o.id),
        'boxes', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'index', b.box_index, 'token', b.token, 'short_code', b.short_code,
            'packed_at', b.packed_at, 'delivered_at', b.delivered_at,
            'photos', (select coalesce(jsonb_agg(jsonb_build_object('kind', x.kind, 'path', x.photo_path) order by x.id), '[]') from public.box_scans x where x.box_id = b.id and x.photo_path is not null),
            'label_printed', b.printed_vehicle_id is not null,
            'label_stale', b.printed_vehicle_id is not null and (b.printed_vehicle_id, b.printed_position) is distinct from (r.vehicle_id, st.position))
            order by b.box_index), '[]') from public.boxes b where b.order_id = o.id),
        'route_id', r.id, 'vehicle_id', r.vehicle_id, 'vehicle_name', v.name, 'position', st.position,
        'refund_clp', (select sum(amount_clp) from public.refunds where order_id = o.id)) order by o.number), '[]')
      from public.orders o join public.communes c on c.code = o.commune_code
      left join public.route_stops st on st.order_id = o.id left join public.routes r on r.id = st.route_id
      left join public.vehicles v on v.id = r.vehicle_id
      where o.delivery_date = p_day and o.status not in ('expired', 'cancelled')),
    'vehicles', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'capacity_boxes', v.capacity_boxes,
        'driver_name', p.full_name) order by v.name), '[]')
      from public.vehicles v join public.profiles p on p.id = v.driver_id where v.active),
    'routes', (select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('vehicle_name', v.name, 'driver_name', p.full_name,
        'capacity_boxes', v.capacity_boxes,
        'track', (select coalesce(jsonb_agg(jsonb_build_array(t.lat, t.lng) order by t.recorded_at, t.id), '[]')
                  from public.driver_positions t where t.route_id = r.id),
        'last_position_at', (select max(recorded_at) from public.driver_positions where route_id = r.id)) order by v.name), '[]')
      from public.routes r join public.vehicles v on v.id = r.vehicle_id join public.profiles p on p.id = r.driver_id
      where r.delivery_date = p_day));
end $$;

create function public._short_code() returns text language plpgsql volatile set search_path = public as $$
declare alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; v text; h text;
begin
  loop
    v := ''; h := replace(gen_random_uuid()::text, '-', '');
    for i in 0..5 loop v := v || substr(alphabet, (('x' || substr(h, i * 2 + 1, 2))::bit(8)::int % 31) + 1, 1); end loop;
    exit when not exists (select 1 from public.boxes where short_code = v);
  end loop;
  return v;
end $$;

create function public.admin_close_day(p_day date) returns integer
language plpgsql security definer set search_path = public as $$
declare s public.settings; v_count integer;
begin
  perform public._require_role('admin');
  perform pg_advisory_xact_lock(hashtext('veguitapp_capacity'));
  select * into s from public.settings;
  if exists (select 1 from public.closed_days where day = p_day) then raise exception 'Ese día ya está cerrado'; end if;
  if not s.test_mode and now() < public._cutoff_at(p_day) + make_interval(mins => s.grace_minutes) then
    raise exception 'Todavía se reciben pedidos para ese día';
  end if;
  -- Quien estaba pagando queda vencido; si su pago llega igual, se devuelve.
  update public.orders set status = 'expired' where delivery_date = p_day and status = 'pending_payment';
  if not exists (select 1 from public.orders where delivery_date = p_day and status = 'paid') then
    raise exception 'No hay pedidos pagados para ese día';
  end if;
  insert into public.closed_days (day) values (p_day);
  insert into public.boxes (order_id, box_index, short_code)
    select o.id, n, public._short_code() from public.orders o, generate_series(1, o.box_count) n
    where o.delivery_date = p_day and o.status = 'paid';
  update public.orders set status = 'to_pack' where delivery_date = p_day and status = 'paid';
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- p_routes: [{vehicle_id, distance_m, duration_min, order_ids: [...]}]. Reemplaza el plan completo del día.
create function public.admin_save_routes(p_day date, p_routes jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare r jsonb; v public.vehicles; v_route uuid; v_boxes integer; v_ids uuid[]; v_all uuid[] := '{}';
begin
  perform public._require_role('admin');
  if not exists (select 1 from public.closed_days where day = p_day) then raise exception 'Primero cierra los pedidos del día'; end if;
  perform 1 from public.routes where delivery_date = p_day for update;
  if exists (select 1 from public.routes where delivery_date = p_day and status <> 'planned') then
    raise exception 'Ya salió un camión: las rutas de este día no se pueden cambiar';
  end if;
  delete from public.routes where delivery_date = p_day;
  for r in select * from jsonb_array_elements(p_routes) loop
    select array_agg(x::uuid) into v_ids from jsonb_array_elements_text(r -> 'order_ids') x;
    continue when v_ids is null;
    select * into v from public.vehicles where id = (r ->> 'vehicle_id')::uuid and active and driver_id is not null;
    if not found then raise exception 'Ese camión no está disponible o no tiene despachador'; end if;
    select sum(box_count) into v_boxes from public.orders where id = any (v_ids);
    if v_boxes > v.capacity_boxes then raise exception '% lleva % cajas y solo caben %', v.name, v_boxes, v.capacity_boxes; end if;
    insert into public.routes (delivery_date, vehicle_id, driver_id, distance_m, duration_min)
      values (p_day, v.id, v.driver_id, (r ->> 'distance_m')::integer, (r ->> 'duration_min')::integer) returning id into v_route;
    insert into public.route_stops (route_id, order_id, position)
      select v_route, u.id, u.n from unnest(v_ids) with ordinality u(id, n);
    v_all := v_all || v_ids;
  end loop;
  if exists (select 1 from public.orders where delivery_date = p_day and status in ('to_pack', 'packed') and id <> all (v_all))
     or exists (select 1 from public.orders where id = any (v_all) and (delivery_date <> p_day or status not in ('to_pack', 'packed'))) then
    raise exception 'Las rutas deben incluir todos los pedidos del día, y solo esos';
  end if;
end $$;

create function public.admin_mark_labels_printed(p_day date) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_role('admin');
  update public.boxes b set printed_vehicle_id = r.vehicle_id, printed_position = st.position
    from public.route_stops st join public.routes r on r.id = st.route_id
    where st.order_id = b.order_id and r.delivery_date = p_day;
end $$;

create function public.purchase_list(p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_role('admin', 'packer');
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.category, x.name), '[]') from (
    select p.id, p.slug, p.name, p.category, i.unit_label, sum(i.qty)::integer as qty, count(*)::integer as orders
    from public.order_items i join public.orders o on o.id = i.order_id join public.products p on p.id = i.product_id
    where o.delivery_date = p_day and o.status not in ('pending_payment', 'expired', 'cancelled')
    group by p.id, i.unit_label) x);
end $$;

-- ── Admin: catálogo y ajustes ────────────────────────────────────────────
create function public.admin_update_product(p_id uuid, p_price_clp integer, p_available boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_role('admin');
  update public.products set price_clp = p_price_clp, available = p_available where id = p_id;
  if not found then raise exception 'Producto inexistente'; end if;
end $$;

create function public.admin_settings() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public._require_role('admin');
  return (select to_jsonb(s) - 'id' from public.settings s) || jsonb_build_object(
    'communes', (select jsonb_agg(to_jsonb(c) order by c.name) from public.communes c),
    'vehicles', (select coalesce(jsonb_agg(to_jsonb(v) || jsonb_build_object('driver_name', p.full_name) order by v.name), '[]')
                 from public.vehicles v left join public.profiles p on p.id = v.driver_id));
end $$;

create function public.admin_update_commune(p_code text, p_fee_clp integer, p_active boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_role('admin');
  update public.communes set delivery_fee_clp = p_fee_clp, active = p_active where code = p_code;
end $$;

create function public.admin_update_vehicle(p_id uuid, p_capacity integer, p_active boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_role('admin');
  update public.vehicles set capacity_boxes = p_capacity, active = p_active where id = p_id;
end $$;

create function public.admin_update_settings(p_cutoff time, p_min_order_clp integer, p_free_from_clp integer) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_role('admin');
  update public.settings set cutoff_time = p_cutoff, min_order_clp = p_min_order_clp, free_delivery_from_clp = p_free_from_clp where id;
end $$;

-- ── Armador ──────────────────────────────────────────────────────────────
create function public.packer_queue() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_day date;
begin
  perform public._require_role('packer', 'admin');
  select min(delivery_date) into v_day from public.orders where status = 'to_pack';
  if v_day is null then select max(delivery_date) into v_day from public.orders where status = 'packed'; end if;
  -- Sin teléfono, dirección ni montos: para armar no hacen falta.
  return jsonb_build_object('day', v_day, 'orders', (
    select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'number', o.number, 'status', o.status,
      'first_name', split_part(o.contact_name, ' ', 1), 'allow_substitutions', o.allow_substitutions,
      'vehicle_name', v.name, 'driver_name', p.full_name, 'position', st.position,
      'items', (select jsonb_agg(jsonb_build_object('id', i.id, 'slug', pr.slug, 'product_id', i.product_id, 'product_name', i.product_name,
          'category', pr.category, 'unit_label', i.unit_label, 'qty', i.qty, 'picked_qty', i.picked_qty,
          'substitute_name', i.substitute_name) order by pr.sort, pr.name)
        from public.order_items i join public.products pr on pr.id = i.product_id where i.order_id = o.id),
      'boxes', (select jsonb_agg(jsonb_build_object('index', b.box_index, 'short_code', b.short_code, 'packed_at', b.packed_at) order by b.box_index)
        from public.boxes b where b.order_id = o.id)
      ) order by v.name nulls last, st.position desc nulls last, o.number), '[]')
    from public.orders o left join public.route_stops st on st.order_id = o.id left join public.routes r on r.id = st.route_id
    left join public.vehicles v on v.id = r.vehicle_id left join public.profiles p on p.id = r.driver_id
    where o.delivery_date = v_day and o.status in ('to_pack', 'packed')));
end $$;

create function public.pick_item(p_item_id uuid, p_picked_qty integer, p_substitute_id uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare i public.order_items; o public.orders; sub public.products;
begin
  perform public._require_role('packer', 'admin');
  select * into i from public.order_items where id = p_item_id for update;
  select * into o from public.orders where id = i.order_id;
  if o.status is distinct from 'to_pack' then raise exception 'Este pedido ya no se está armando'; end if;
  if p_picked_qty is null or p_picked_qty not between 0 and i.qty then raise exception 'Cantidad inválida'; end if;
  if p_substitute_id is not null then
    if not o.allow_substitutions then raise exception 'El cliente no autorizó reemplazos en este pedido'; end if;
    if p_picked_qty = i.qty then raise exception 'No falta nada que reemplazar'; end if;
    select * into sub from public.products where id = p_substitute_id and id <> i.product_id;
    if not found then raise exception 'Elige otro producto para reemplazar'; end if;
  end if;
  update public.order_items set picked_qty = p_picked_qty, substitute_product_id = sub.id,
    substitute_name = sub.name, substitute_price_clp = sub.price_clp where id = i.id;
end $$;

create function public._find_box(p_code text) returns public.boxes
language plpgsql stable security definer set search_path = public as $$
declare b public.boxes; v text := trim(p_code);
begin
  if v ~* '^vgt:[0-9a-f-]{36}$' then select * into b from public.boxes where token = substr(v, 5)::uuid;
  else select * into b from public.boxes where short_code = upper(replace(v, ' ', '')); end if;
  if b.id is null then raise exception 'Ese código no es de una caja de Veguitapp'; end if;
  return b;
end $$;

create function public.scan_packed(p_code text, p_photo_path text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b public.boxes; o public.orders; v_already boolean; v_left integer; v_refund integer;
begin
  perform public._require_role('packer', 'admin');
  b := public._find_box(p_code);
  select * into o from public.orders where id = b.order_id for update;
  select * into b from public.boxes where id = b.id;
  v_already := b.packed_at is not null;
  if not v_already then
    if o.status <> 'to_pack' then raise exception 'El pedido % no está para armar', o.number; end if;
    if not exists (select 1 from public.route_stops where order_id = o.id) then
      raise exception 'El pedido % todavía no tiene camión. Avísale al admin', o.number;
    end if;
    if exists (select 1 from public.order_items where order_id = o.id and picked_qty is null) then
      raise exception 'Faltan productos por revisar en el pedido %', o.number;
    end if;
    update public.boxes set packed_at = now(), packed_by = auth.uid() where id = b.id;
    insert into public.box_scans (box_id, kind, scanned_by, photo_path) values (b.id, 'packed', auth.uid(), p_photo_path);
  end if;
  select count(*) into v_left from public.boxes where order_id = o.id and packed_at is null;
  if v_left = 0 and o.status = 'to_pack' then
    update public.orders set status = 'packed', packed_at = now() where id = o.id;
    -- Reemplazo más caro: no se cobra. Más barato: se devuelve la diferencia.
    select coalesce(sum((qty - picked_qty) * greatest(0, unit_price_clp - coalesce(substitute_price_clp, 0))), 0)
      into v_refund from public.order_items where order_id = o.id;
    if v_refund > 0 then
      insert into public.refunds (order_id, amount_clp, reason) values (o.id, v_refund, 'missing_items');
    end if;
  end if;
  return (select jsonb_build_object('order_number', o.number, 'box_index', b.box_index, 'box_count', o.box_count, 'boxes_left', v_left,
      'already_scanned', v_already, 'vehicle_name', v.name, 'driver_name', p.full_name, 'position', st.position)
    from public.route_stops st join public.routes r on r.id = st.route_id join public.vehicles v on v.id = r.vehicle_id
    join public.profiles p on p.id = r.driver_id where st.order_id = o.id);
end $$;

-- ── Despachador ──────────────────────────────────────────────────────────
create function public.my_route() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r public.routes;
begin
  perform public._require_role('driver');
  select * into r from public.routes where driver_id = auth.uid()
    and (status <> 'finished' or finished_at > now() - interval '12 hours')
    order by (status = 'in_progress') desc, (status = 'planned') desc, delivery_date limit 1;
  if not found then return null; end if;
  return to_jsonb(r) || jsonb_build_object(
    'test_mode', (select test_mode from public.settings),
    'vehicle_name', (select name from public.vehicles where id = r.vehicle_id),
    'depot', (select jsonb_build_object('name', depot_name, 'lat', depot_lat, 'lng', depot_lng) from public.settings),
    'stops', (select jsonb_agg(jsonb_build_object('order_id', o.id, 'number', o.number, 'position', st.position, 'status', o.status,
        'contact_name', o.contact_name, 'contact_phone', o.contact_phone, 'address_line', o.address_line, 'address_extra', o.address_extra,
        'commune_name', c.name, 'delivery_notes', o.delivery_notes, 'lat', o.lat, 'lng', o.lng, 'failure_reason', o.failure_reason,
        'boxes', (select jsonb_agg(jsonb_build_object('index', b.box_index, 'short_code', b.short_code, 'delivered_at', b.delivered_at) order by b.box_index)
                  from public.boxes b where b.order_id = o.id)) order by st.position)
      from public.route_stops st join public.orders o on o.id = st.order_id join public.communes c on c.code = o.commune_code
      where st.route_id = r.id));
end $$;

create function public.start_route(p_route_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.routes; v_left integer;
begin
  perform public._require_role('driver');
  select * into r from public.routes where id = p_route_id and driver_id = auth.uid() for update;
  if not found then raise exception 'Esa ruta no es tuya'; end if;
  if r.status <> 'planned' then raise exception 'Esta ruta ya partió'; end if;
  if r.delivery_date > (now() at time zone public.app_tz())::date and not (select test_mode from public.settings) then
    raise exception 'Esta ruta es para otro día';
  end if;
  select count(*) into v_left from public.route_stops st join public.orders o on o.id = st.order_id
    where st.route_id = r.id and o.status <> 'packed';
  if v_left > 0 then raise exception 'Faltan % pedidos por armar para este camión', v_left; end if;
  update public.routes set status = 'in_progress', started_at = now() where id = r.id;
  update public.orders set status = 'on_route' where id in (select order_id from public.route_stops where route_id = r.id);
end $$;

create function public.report_position(p_route_id uuid, p_lat float8, p_lng float8, p_accuracy float8 default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.routes where id = p_route_id and driver_id = auth.uid() and status = 'in_progress') then
    raise exception 'Esta ruta no está en curso';
  end if;
  insert into public.driver_positions (route_id, lat, lng, accuracy_m) values (p_route_id, p_lat, p_lng, p_accuracy);
end $$;

create function public._finish_route_if_done(p_route_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.route_stops st join public.orders o on o.id = st.order_id
             where st.route_id = p_route_id and o.status = 'on_route') then return false; end if;
  update public.routes set status = 'finished', finished_at = now() where id = p_route_id and status = 'in_progress';
  return true;
end $$;

create function public.scan_delivered(p_code text, p_photo_path text default null, p_lat float8 default null, p_lng float8 default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b public.boxes; o public.orders; r public.routes; v_already boolean; v_left integer; v_done boolean := false;
begin
  perform public._require_role('driver');
  b := public._find_box(p_code);
  -- Primero la ruta, después el pedido: dos entregas a la vez no se bloquean entre sí.
  select x.* into r from public.routes x join public.route_stops st on st.route_id = x.id where st.order_id = b.order_id for update of x;
  if r.driver_id is distinct from auth.uid() then raise exception 'Esta caja va en otro camión. No la entregues'; end if;
  select * into o from public.orders where id = b.order_id for update;
  select * into b from public.boxes where id = b.id;
  v_already := b.delivered_at is not null;
  if not v_already then
    if o.status <> 'on_route' then raise exception 'El pedido % no está en ruta', o.number; end if;
    update public.boxes set delivered_at = now(), delivered_by = auth.uid() where id = b.id;
    insert into public.box_scans (box_id, kind, scanned_by, photo_path, lat, lng)
      values (b.id, 'delivered', auth.uid(), p_photo_path, p_lat, p_lng);
  end if;
  select count(*) into v_left from public.boxes where order_id = o.id and delivered_at is null;
  if v_left = 0 and o.status = 'on_route' then
    update public.orders set status = 'delivered', delivered_at = now() where id = o.id;
    v_done := public._finish_route_if_done(r.id);
  end if;
  return jsonb_build_object('order_id', o.id, 'order_number', o.number, 'box_index', b.box_index, 'box_count', o.box_count,
    'boxes_left', v_left, 'already_scanned', v_already, 'route_finished', v_done);
end $$;

create function public.fail_delivery(p_order_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare r public.routes; o public.orders;
begin
  perform public._require_role('driver');
  if p_reason is null or p_reason not in ('nadie_recibe', 'direccion_erronea', 'rechazado') then raise exception 'Elige un motivo'; end if;
  select x.* into r from public.routes x join public.route_stops st on st.route_id = x.id where st.order_id = p_order_id for update of x;
  if r.driver_id is distinct from auth.uid() then raise exception 'Ese pedido no está en tu ruta'; end if;
  select * into o from public.orders where id = p_order_id for update;
  if exists (select 1 from public.boxes where order_id = o.id and delivered_at is not null) then
    raise exception 'Ya entregaste una caja de este pedido. Escanea las que faltan';
  end if;
  update public.orders set status = 'delivery_failed', failure_reason = p_reason where id = o.id;
  perform public._finish_route_if_done(r.id);
end $$;

-- ── Quién puede llamar qué ───────────────────────────────────────────────
grant execute on function public.get_shop() to anon, authenticated;
grant execute on function
  public.place_order(jsonb), public.simulate_payment(uuid), public.cancel_order(uuid), public.my_orders(), public.my_order(uuid),
  public.admin_days(), public.admin_day(date), public.admin_close_day(date), public.admin_save_routes(date, jsonb),
  public.admin_mark_labels_printed(date), public.purchase_list(date), public.admin_update_product(uuid, integer, boolean),
  public.admin_settings(), public.admin_update_commune(text, integer, boolean), public.admin_update_vehicle(uuid, integer, boolean),
  public.admin_update_settings(time, integer, integer),
  public.packer_queue(), public.pick_item(uuid, integer, uuid), public.scan_packed(text, text),
  public.my_route(), public.start_route(uuid), public.report_position(uuid, float8, float8, float8),
  public.scan_delivered(text, text, float8, float8), public.fail_delivery(uuid, text)
  to authenticated;
grant execute on function public.record_payment(uuid, text, text, integer), public.expire_orders() to service_role;
