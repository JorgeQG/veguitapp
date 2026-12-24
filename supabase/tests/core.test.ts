import { resolve } from 'node:path';
import { beforeAll, beforeEach, describe, expect, test } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { openLocalDb, rebuildLocalDb, rpc, type Caller } from '../../packages/db/src/index';
import { BOX_MAX_GRAMS, CHECKOUT_HOLD_MINUTES, ORDER_STATUSES, ORDER_TRANSITIONS, boxesForGrams, planRoutes } from '../../packages/shared/src/index';

const id = (n: number): Caller => ({ userId: `00000000-0000-4000-8000-00000000000${n}` });
const [client, client2, packer, driver1, driver2, admin] = [1, 2, 3, 4, 5, 6].map(id) as [Caller, Caller, Caller, Caller, Caller, Caller];
let db: PGlite;
let day: string;
const products: Record<string, string> = {};
const one = async (sql: string, args: unknown[] = []) => (await db.query<any>(sql, args)).rows[0];

beforeAll(async () => { db = await openLocalDb(resolve(__dirname, '..')); });
beforeEach(async () => {
  await rebuildLocalDb(db, resolve(__dirname, '..'));
  for (const p of (await db.query<any>('select id, slug from products')).rows) products[p.slug] = p.id;
  day = (await one('select _next_delivery_date()::text d')).d;
});

const payload = (over: Record<string, unknown> = {}) => ({
  items: [{ product_id: products.papa, qty: 4 }, { product_id: products.palta, qty: 2 }],
  expected_date: day, commune_code: 'nunoa', address_line: 'Calle de prueba 123', contact_name: 'Nombre Prueba',
  contact_phone: '+56900000000', lat: -33.45, lng: -70.6, allow_substitutions: false, ...over,
});
const place = (who: Caller = client, over = {}) => rpc<string>(db, who, 'place_order', { p_order: payload(over) });
const paid = async (who: Caller = client, over = {}) => { const o = await place(who, over); await rpc(db, who, 'simulate_payment', { p_order_id: o }); return o; };
const status = async (o: string) => (await one('select status from orders where id=$1', [o])).status;
const boxesOf = async (o: string) => (await db.query<any>('select * from boxes where order_id=$1 order by box_index', [o])).rows;
async function closeAndPlan() {
  await rpc(db, admin, 'admin_close_day', { p_day: day });
  const d = await rpc<any>(db, admin, 'admin_day', { p_day: day });
  const plan = planRoutes(d.depot, d.orders.map((o: any) => ({ id: o.id, lat: o.lat, lng: o.lng, boxes: o.box_count })),
    d.vehicles.map((v: any) => ({ id: v.id, capacity: v.capacity_boxes })));
  await rpc(db, admin, 'admin_save_routes', { p_day: day, p_routes: plan.routes.map((r) => ({ vehicle_id: r.truckId, distance_m: r.distanceM, duration_min: r.durationMin, order_ids: r.stopIds })) });
}
async function pack(o: string) {
  await db.query('update order_items set picked_qty = qty where order_id=$1 and picked_qty is null', [o]);
  for (const b of await boxesOf(o)) await rpc(db, packer, 'scan_packed', { p_code: `vgt:${b.token}` });
}
const driverOf = async (o: string): Promise<Caller> => ({ userId: (await one('select r.driver_id d from routes r join route_stops s on s.route_id=r.id where s.order_id=$1', [o])).d });
const routeOf = async (o: string) => (await one('select route_id r from route_stops where order_id=$1', [o])).r;

describe('paridad SQL y TypeScript', () => {
  test('transiciones y constantes', async () => {
    for (const a of ORDER_STATUSES) for (const b of ORDER_STATUSES)
      expect((await one('select order_transition_allowed($1::order_status,$2::order_status) ok', [a, b])).ok, `${a}->${b}`).toBe(ORDER_TRANSITIONS[a].includes(b));
    expect(await one('select box_max_grams() g, checkout_hold_minutes() m')).toEqual({ g: BOX_MAX_GRAMS, m: CHECKOUT_HOLD_MINUTES });
    for (const g of [1, 14999, 15000, 15001, 45001]) expect((await one('select boxes_for_grams($1) b', [g])).b).toBe(boxesForGrams(g));
  });
});

describe('permisos', () => {
  test('ninguna función interna o de pagos queda abierta', async () => {
    const open = (await db.query<any>(`select p.proname n from pg_proc p join pg_namespace s on s.oid=p.pronamespace
      where s.nspname='public' and has_function_privilege('anon', p.oid, 'execute') order by 1`)).rows.map((r) => r.n);
    expect(open).toEqual(['app_tz', 'get_shop']);
    const auth = (await db.query<any>(`select p.proname n from pg_proc p join pg_namespace s on s.oid=p.pronamespace
      where s.nspname='public' and has_function_privilege('authenticated', p.oid, 'execute')`)).rows.map((r) => r.n);
    expect(auth.filter((n) => n.startsWith('_'))).toEqual([]);
    expect(auth).not.toContain('record_payment');
    expect((await one(`select count(*)::int n from pg_tables where schemaname='public' and not rowsecurity`)).n).toBe(0);
  });
  test('nadie escribe tablas directo, y cada cliente lee solo lo suyo', async () => {
    const o = await paid();
    const as = (who: any, sql: string) => db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims',$1,true)`, [JSON.stringify({ sub: who.userId, role: 'authenticated' })]);
      await tx.exec('set local role authenticated');
      return (await tx.query<any>(sql)).rows;
    });
    expect(await as(client, 'select id from orders')).toHaveLength(1);
    expect(await as(client2, 'select id from orders')).toHaveLength(0);
    expect(await as(client2, 'select id from order_items')).toHaveLength(0);
    await expect(as(client, `update orders set status='delivered'`)).rejects.toThrow(/permission denied/);
    await expect(as(client, `update profiles set role='admin'`)).rejects.toThrow(/permission denied/);
    await expect(as(client, 'select * from driver_positions')).rejects.toThrow(/permission denied/);
    await expect(as(client, 'select * from boxes')).rejects.toThrow(/permission denied/);
    expect(await rpc(db, client2, 'my_order', { p_order_id: o })).toBeNull();
    await expect(rpc(db, client2, 'cancel_order', { p_order_id: o })).rejects.toThrow(/No encontramos/);
  });
  test('cada perfil queda fuera de lo ajeno', async () => {
    for (const who of [client, packer, driver1]) await expect(rpc(db, who, 'admin_day', { p_day: day })).rejects.toThrow(/permiso/);
    for (const who of [client, driver1]) await expect(rpc(db, who, 'packer_queue')).rejects.toThrow(/permiso/);
    for (const who of [client, packer]) await expect(rpc(db, who, 'my_route')).rejects.toThrow(/permiso/);
    await expect(rpc(db, packer, 'place_order', { p_order: payload() })).rejects.toThrow(/permiso/);
  });
});

describe('pedido y dinero', () => {
  test('el total lo calcula la base', async () => {
    const o = await place(client, { total_clp: 1, items: [{ product_id: products.papa, qty: 4, price_clp: 1 }, { product_id: products.palta, qty: 2 }] });
    expect(await one('select subtotal_clp s, delivery_fee_clp d, total_clp t from orders where id=$1', [o])).toEqual({ s: 19140, d: 2500, t: 21640 });
    await db.exec('update products set price_clp = 9');
    expect((await one('select total_clp t from orders where id=$1', [o])).t).toBe(21640);
    await expect(db.query('update orders set total_clp=1, subtotal_clp=1, delivery_fee_clp=0 where id=$1', [o])).rejects.toThrow(/no cambian/);
  });
  test('rechazos: mínimo, comuna, agotado, cantidad, fecha cambiada', async () => {
    await expect(place(client, { items: [{ product_id: products.cilantro, qty: 1 }] })).rejects.toThrow('La compra mínima es de $15.000');
    await expect(place(client, { items: [] })).rejects.toThrow(/vacío/);
    await expect(place(client, { commune_code: 'valparaiso' })).rejects.toThrow(/comuna/);
    await rpc(db, admin, 'admin_update_commune', { p_code: 'vitacura', p_fee_clp: 3500, p_active: false });
    await expect(place(client, { commune_code: 'vitacura' })).rejects.toThrow(/comuna/);
    await expect(place(client, { items: [{ product_id: products.papa, qty: 10 }, { product_id: products.albahaca, qty: 1 }] })).rejects.toThrow(/disponible/);
    await expect(place(client, { items: [{ product_id: products.papa, qty: 20 }, { product_id: products.palta, qty: -1 }] })).rejects.toThrow();
    await expect(place(client, { expected_date: '2020-01-01' })).rejects.toThrow(/cambió/);
  });
  test('se puede pedir desde las 52 comunas de la Región Metropolitana', async () => {
    const { communes } = await rpc<any>(db, client, 'get_shop');
    expect(communes).toHaveLength(52);
    expect(new Set(communes.map((c: any) => c.name)).size).toBe(52);
    for (const c of communes) {
      expect(c.lat > -34.3 && c.lat < -32.9 && c.lng > -71.8 && c.lng < -69.7, c.name).toBe(true);
      expect(c.delivery_fee_clp, c.name).toBeGreaterThan(0);
    }
    const o = await place(client, { commune_code: 'melipilla' });
    expect((await one('select delivery_fee_clp d from orders where id=$1', [o])).d).toBe(12000);
  });
  test('despacho gratis desde el monto configurado', async () => {
    const o = await place(client, { items: [{ product_id: products.palta, qty: 10 }] });
    expect((await one('select delivery_fee_clp d from orders where id=$1', [o])).d).toBe(0);
  });
  test('pago idempotente; uno tardío o distinto se devuelve', async () => {
    const o = await place();
    const pay = (pid: string, amount: number) => rpc(db, 'service', 'record_payment', { p_order_id: o, p_provider: 'mercadopago', p_payment_id: pid, p_amount_clp: amount });
    expect(await pay('x', 5)).toBe('stray');
    expect(await pay('a', 21640)).toBe('confirmed');
    expect(await pay('a', 21640)).toBe('confirmed');
    expect(await pay('b', 21640)).toBe('stray');
    expect(await one('select count(*)::int n, sum(amount_clp)::int s from refunds')).toEqual({ n: 2, s: 21645 });
    const late = await place();
    await db.query(`update orders set payment_deadline = now() - interval '1 minute' where id=$1`, [late]);
    expect(await rpc(db, client, 'simulate_payment', { p_order_id: late })).toBe('stray');
    expect(await rpc(db, 'service', 'expire_orders')).toBe(1);
  });
  test('sin modo de prueba no hay pago simulado ni cierre adelantado', async () => {
    const o = await place();
    await db.exec('update settings set test_mode=false');
    await expect(rpc(db, client, 'simulate_payment', { p_order_id: o })).rejects.toThrow(/apagado/);
    await expect(rpc(db, admin, 'admin_close_day', { p_day: day })).rejects.toThrow(/Todavía/);
  });
  test('cancelar devuelve todo antes del cierre y se bloquea después', async () => {
    const a = await paid(), b = await paid();
    await rpc(db, client, 'cancel_order', { p_order_id: a });
    expect(await one('select amount_clp a, reason r from refunds where order_id=$1', [a])).toEqual({ a: 21640, r: 'cancelled' });
    await closeAndPlan();
    await expect(rpc(db, client, 'cancel_order', { p_order_id: b })).rejects.toThrow(/ya no se puede/);
  });
});

describe('fecha de entrega', () => {
  const next = async (local: string) => (await one(`select _next_delivery_date(1, $1::timestamp at time zone app_tz())::text d`, [local])).d;
  test('cierre a las 20:00, sin domingos ni feriados', async () => {
    expect(await next('2027-03-02 19:59')).toBe('2027-03-03');
    expect(await next('2027-03-02 20:00')).toBe('2027-03-04');
    expect(await next('2027-03-06 10:00')).toBe('2027-03-08');
    expect(await next('2026-12-24 10:00')).toBe('2026-12-26');
  });
  test('sin cupo, ofrece el día siguiente', async () => {
    await db.exec('update vehicles set capacity_boxes = 1');
    await paid(); await paid();
    expect((await one('select _next_delivery_date()::text d')).d > day).toBe(true);
    await expect(place()).rejects.toThrow(/cambió/);
  });
});

describe('día completo', () => {
  test('cierre, rutas, armado, reparto y seguimiento', async () => {
    const big = await paid(client, { items: [{ product_id: products.sandia, qty: 4 }] });
    const small = await paid(client2, { lat: -33.41, lng: -70.64, commune_code: 'recoleta' });
    await rpc(db, admin, 'admin_mark_labels_printed', { p_day: day });
    await closeAndPlan();
    expect((await boxesOf(big))).toHaveLength(2);
    expect((await one('select _next_delivery_date()::text d')).d > day).toBe(true);

    const [b1, b2] = await boxesOf(big);
    await expect(rpc(db, packer, 'scan_packed', { p_code: `vgt:${b1.token}` })).rejects.toThrow(/por revisar/);
    await expect(rpc(db, driver1, 'scan_packed', { p_code: b1.short_code })).rejects.toThrow(/permiso/);
    await expect(rpc(db, packer, 'scan_packed', { p_code: 'https://otra.cosa' })).rejects.toThrow(/no es de una caja/);
    await db.query('update order_items set picked_qty = qty where order_id=$1', [big]);
    const r1 = await rpc<any>(db, packer, 'scan_packed', { p_code: `vgt:${b1.token}` });
    expect(r1).toMatchObject({ boxes_left: 1, already_scanned: false });
    expect(r1.vehicle_name).toMatch(/Camión/);
    expect(r1.position).toBeGreaterThan(0);
    expect(await status(big)).toBe('to_pack');
    expect(await rpc<any>(db, packer, 'scan_packed', { p_code: `vgt:${b1.token}` })).toMatchObject({ already_scanned: true });

    const drv = await driverOf(big);
    await expect(rpc(db, drv, 'start_route', { p_route_id: await routeOf(big) })).rejects.toThrow(/por armar/);
    await rpc(db, packer, 'scan_packed', { p_code: b2.short_code.toLowerCase() });
    expect(await status(big)).toBe('packed');
    await pack(small);
    for (const o of [big, small]) {
      const r = await routeOf(o);
      if ((await one('select status s from routes where id=$1', [r])).s === 'planned') await rpc(db, await driverOf(o), 'start_route', { p_route_id: r });
    }
    await rpc(db, drv, 'report_position', { p_route_id: await routeOf(big), p_lat: -33.43, p_lng: -70.64 });
    const seen = await rpc<any>(db, client, 'my_order', { p_order_id: big });
    expect(seen.tracking.position).toMatchObject({ lat: -33.43, lng: -70.64 });
    expect(JSON.stringify(seen)).not.toContain('-33.41');
    const other = (drv as any).userId === (driver1 as any).userId ? driver2 : driver1;
    await expect(rpc(db, other, 'scan_delivered', { p_code: `vgt:${b1.token}` })).rejects.toThrow(/otro camión/);
    await expect(rpc(db, other, 'report_position', { p_route_id: await routeOf(big), p_lat: 0, p_lng: 0 })).rejects.toThrow(/no está en curso/);
    await rpc(db, drv, 'scan_delivered', { p_code: `vgt:${b1.token}` });
    expect(await status(big)).toBe('on_route');
    await expect(rpc(db, drv, 'fail_delivery', { p_order_id: big, p_reason: 'nadie_recibe' })).rejects.toThrow(/Ya entregaste/);
    await rpc(db, drv, 'scan_delivered', { p_code: `vgt:${b2.token}`, p_lat: -33.45, p_lng: -70.6 });
    expect(await status(big)).toBe('delivered');
    expect((await rpc<any>(db, client, 'my_order', { p_order_id: big })).tracking).toBeNull();
    await rpc(db, await driverOf(small), 'fail_delivery', { p_order_id: small, p_reason: 'nadie_recibe' });
    expect((await one(`select count(*)::int n from routes where status <> 'finished'`)).n).toBe(0);
  });
  test('la foto del QR la guarda solo quien escaneó y la ve solo el admin', async () => {
    const o = await paid();
    await closeAndPlan();
    await db.query('update order_items set picked_qty = qty where order_id=$1', [o]);
    const [b] = await boxesOf(o), path = '00000000-0000-4000-8000-0000000000aa.jpg';
    await rpc(db, packer, 'scan_packed', { p_code: `vgt:${b.token}`, p_photo_path: path });
    expect(await rpc(db, driver1, 'save_scan_photo', { p_path: path, p_data: 'AAAA' })).toBe(false);
    expect(await rpc(db, packer, 'save_scan_photo', { p_path: path, p_data: 'QUJD' })).toBe(true);
    expect(await rpc(db, admin, 'admin_scan_photo', { p_path: path })).toBe('QUJD');
    await expect(rpc(db, client, 'admin_scan_photo', { p_path: path })).rejects.toThrow(/permiso/);
    await expect(rpc(db, client, 'save_scan_photo', { p_path: path, p_data: 'AAAA' })).rejects.toThrow(/permiso/);
  });
  test('pedidos de prueba: solo admin, solo en modo de prueba, y el admin sigue siendo admin', async () => {
    await rpc(db, admin, 'admin_create_test_orders', { p_count: 20 });
    expect((await one(`select count(*)::int n from orders where status='paid'`)).n).toBe(20);
    await closeAndPlan();
    await expect(rpc(db, client, 'admin_create_test_orders', { p_count: 1 })).rejects.toThrow(/permiso/);
    await db.exec('update settings set test_mode=false');
    await expect(rpc(db, admin, 'admin_create_test_orders', { p_count: 1 })).rejects.toThrow(/apagados/);
  });
  test('faltantes y reemplazos', async () => {
    const no = await paid(), yes = await paid(client2, { allow_substitutions: true });
    await closeAndPlan();
    const item = async (o: string, slug: string) => (await one('select id from order_items where order_id=$1 and product_id=$2', [o, products[slug]])).id;
    await expect(rpc(db, packer, 'pick_item', { p_item_id: await item(no, 'palta'), p_picked_qty: 1, p_substitute_id: products.tomate })).rejects.toThrow(/no autorizó/);
    await rpc(db, packer, 'pick_item', { p_item_id: await item(no, 'palta'), p_picked_qty: 1 });
    await rpc(db, packer, 'pick_item', { p_item_id: await item(yes, 'palta'), p_picked_qty: 0, p_substitute_id: products.tomate });
    await rpc(db, packer, 'pick_item', { p_item_id: await item(yes, 'papa'), p_picked_qty: 3, p_substitute_id: products.huevos });
    await pack(no); await pack(yes);
    expect((await one('select amount_clp a from refunds where order_id=$1', [no])).a).toBe(4990);
    expect((await one('select amount_clp a from refunds where order_id=$1', [yes])).a).toBe(2 * (4990 - 1490));
  });
  test('las rutas respetan capacidad, cubren todo y avisan etiquetas viejas', async () => {
    const a = await paid(), b = await paid(client2);
    await rpc(db, admin, 'admin_close_day', { p_day: day });
    const [v1, v2] = (await db.query<any>('select id from vehicles order by name')).rows.map((r) => r.id);
    const save = (routes: any[]) => rpc(db, admin, 'admin_save_routes', { p_day: day, p_routes: routes.map((r) => ({ distance_m: 1, duration_min: 1, ...r })) });
    await expect(save([{ vehicle_id: v1, order_ids: [a] }])).rejects.toThrow(/todos los pedidos/);
    await db.query('update vehicles set capacity_boxes=1 where id=$1', [v1]);
    await expect(save([{ vehicle_id: v1, order_ids: [a, b] }])).rejects.toThrow(/solo caben 1/);
    await save([{ vehicle_id: v2, order_ids: [a, b] }]);
    await rpc(db, admin, 'admin_mark_labels_printed', { p_day: day });
    await save([{ vehicle_id: v2, order_ids: [b, a] }]);
    const d = await rpc<any>(db, admin, 'admin_day', { p_day: day });
    expect(d.orders.every((o: any) => o.boxes[0].label_stale)).toBe(true);
  });
});
