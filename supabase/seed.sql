-- Datos de prueba. Precios, tarifas y pesos son de ejemplo: no son los del negocio.
update public.settings set test_mode = true, free_delivery_from_clp = 45000;
insert into public.no_delivery_dates values ('2026-12-25', 'Navidad'), ('2027-01-01', 'Año Nuevo');

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-4000-8000-000000000001', 'cliente@example.com', '{"full_name":"Cliente de prueba"}'),
  ('00000000-0000-4000-8000-000000000002', 'cliente2@example.com', '{"full_name":"Segundo cliente"}'),
  ('00000000-0000-4000-8000-000000000003', 'armado@example.com', '{"full_name":"Armador de prueba"}'),
  ('00000000-0000-4000-8000-000000000004', 'despacho1@example.com', '{"full_name":"Despachador Uno"}'),
  ('00000000-0000-4000-8000-000000000005', 'despacho2@example.com', '{"full_name":"Despachador Dos"}'),
  ('00000000-0000-4000-8000-000000000006', 'admin@example.com', '{"full_name":"Admin de prueba"}');
update public.profiles set role = 'packer' where id = '00000000-0000-4000-8000-000000000003';
update public.profiles set role = 'driver' where id in ('00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000005');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000006';

insert into public.vehicles (name, driver_id, capacity_boxes) values
  ('Camión 1', '00000000-0000-4000-8000-000000000004', 40),
  ('Camión 2', '00000000-0000-4000-8000-000000000005', 40);

insert into public.communes (code, name, active, delivery_fee_clp, lat, lng) values
  ('recoleta', 'Recoleta', true, 2000, -33.4065, -70.6402),
  ('independencia', 'Independencia', true, 2000, -33.4169, -70.6655),
  ('santiago', 'Santiago', true, 2000, -33.4489, -70.6550),
  ('providencia', 'Providencia', true, 2500, -33.4314, -70.6117),
  ('nunoa', 'Ñuñoa', true, 2500, -33.4569, -70.5990),
  ('conchali', 'Conchalí', true, 2500, -33.3850, -70.6750),
  ('quinta-normal', 'Quinta Normal', true, 2500, -33.4400, -70.7010),
  ('estacion-central', 'Estación Central', true, 2500, -33.4615, -70.6990),
  ('san-miguel', 'San Miguel', true, 3000, -33.4970, -70.6510),
  ('san-joaquin', 'San Joaquín', true, 3000, -33.4950, -70.6280),
  ('macul', 'Macul', true, 3000, -33.4870, -70.5980),
  ('huechuraba', 'Huechuraba', false, 3500, -33.3740, -70.6390),
  ('renca', 'Renca', false, 3500, -33.4040, -70.7150),
  ('las-condes', 'Las Condes', false, 3500, -33.4080, -70.5670),
  ('vitacura', 'Vitacura', false, 3500, -33.3880, -70.5830);

insert into public.products (slug, name, category, unit_label, price_clp, weight_g, available, sort) values
  ('tomate', 'Tomate larga vida', 'verduras', '1 kg', 1490, 1000, true, 1),
  ('papa', 'Papa', 'verduras', 'malla 2 kg', 2290, 2000, true, 2),
  ('cebolla', 'Cebolla', 'verduras', '1 kg', 990, 1000, true, 3),
  ('zanahoria', 'Zanahoria', 'verduras', '1 kg', 990, 1000, true, 4),
  ('palta', 'Palta Hass', 'verduras', '1 kg', 4990, 1000, true, 5),
  ('lechuga', 'Lechuga', 'verduras', '1 unidad', 1190, 450, true, 6),
  ('pimenton', 'Pimentón rojo', 'verduras', '1 unidad', 690, 200, true, 7),
  ('choclo', 'Choclo', 'verduras', '4 unidades', 2490, 1400, true, 8),
  ('zapallo-italiano', 'Zapallo italiano', 'verduras', '3 unidades', 1290, 900, true, 9),
  ('brocoli', 'Brócoli', 'verduras', '1 unidad', 1390, 500, true, 10),
  ('limon', 'Limón', 'frutas', '1 kg', 1690, 1000, true, 20),
  ('platano', 'Plátano', 'frutas', '1 kg', 1390, 1000, true, 21),
  ('manzana', 'Manzana roja', 'frutas', '1 kg', 1590, 1000, true, 22),
  ('naranja', 'Naranja', 'frutas', 'malla 2 kg', 2490, 2000, true, 23),
  ('frutilla', 'Frutilla', 'frutas', '500 g', 2190, 500, true, 24),
  ('sandia', 'Sandía', 'frutas', '1 unidad', 4490, 7000, true, 25),
  ('cilantro', 'Cilantro', 'hierbas', '1 atado', 590, 120, true, 40),
  ('albahaca', 'Albahaca', 'hierbas', '1 atado', 890, 120, false, 41),
  ('huevos', 'Huevos de campo', 'despensa', 'bandeja 30', 7990, 1900, true, 60),
  ('porotos', 'Porotos granados', 'despensa', '1 kg desgranado', 4990, 1000, true, 61);
