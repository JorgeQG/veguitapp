-- Pedidos ficticios para probar rutas y armado. Solo con test_mode: usa place_order y simulate_payment reales.
create function public.admin_create_test_orders(p_count integer) returns integer
language plpgsql security definer set search_path = public as $$
declare v_claims text := current_setting('request.jwt.claims', true); v_client uuid; c public.communes; v_items jsonb; v_id uuid; v_day date;
begin
  perform public._require_role('admin');
  if not (select test_mode from public.settings) then raise exception 'Los pedidos de prueba están apagados'; end if;
  select id into v_client from public.profiles where role = 'client' order by created_at, id limit 1;
  for n in 1..least(greatest(p_count, 1), 30) loop
    select * into c from public.communes where active order by random() limit 1;
    select jsonb_agg(jsonb_build_object('product_id', id, 'qty', 2 + floor(random() * 3)::integer)) into v_items
      from (select id from public.products where available and price_clp >= 1300 order by random() limit 6) p;
    v_day := public._next_delivery_date(3);
    if v_day is null then raise exception 'No queda cupo para más pedidos de prueba'; end if;
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_client, 'role', 'authenticated')::text, true);
    v_id := public.place_order(jsonb_build_object('items', v_items, 'expected_date', public._next_delivery_date(
        (select public.boxes_for_grams(sum(p.weight_g::bigint * i.qty)::bigint) from jsonb_to_recordset(v_items) as i(product_id uuid, qty integer) join public.products p on p.id = i.product_id)),
      'commune_code', c.code, 'address_line', 'Dirección de prueba ' || (100 + floor(random() * 900))::integer, 'contact_name', 'Pedido de prueba',
      'contact_phone', '+56900000000', 'lat', c.lat + (random() - 0.5) * 0.02, 'lng', c.lng + (random() - 0.5) * 0.02, 'allow_substitutions', random() < 0.5));
    perform public.simulate_payment(v_id);
    perform set_config('request.jwt.claims', v_claims, true);
  end loop;
  return p_count;
end $$;
grant execute on function public.admin_create_test_orders(integer) to authenticated;
