'use server';
import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { planRoutes, type PlannedRoute } from '@veguitapp/shared';
import type { AdminDay, Result } from '@/lib/types';
import { DbError } from './db';
import { call, COOKIE, localLoginEnabled, TEST_USERS } from './session';

const uuid = z.uuid();
const day = z.iso.date();
const amount = z.number().int().min(0).max(1_000_000);

async function run<T>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    const data = await work();
    revalidatePath('/', 'layout');
    return { ok: true, data };
  } catch (e) {
    if (e instanceof DbError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? 'Revisa los datos' };
    console.error(e);
    return { ok: false, error: 'Algo falló de nuestro lado. Intenta de nuevo' };
  }
}

export async function login(userId: string, next?: string) {
  const u = TEST_USERS.find((x) => x.id === userId);
  if (!u || !localLoginEnabled()) return;
  (await cookies()).set(COOKIE, u.id, { httpOnly: true, sameSite: 'lax', path: '/' });
  const safe = next && /^\/(?![/\\])/.test(next) ? next : null;
  redirect(u.role === 'client' && safe ? safe : u.home);
}
export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect('/ingresar');
}

const orderSchema = z.object({
  items: z.array(z.object({ product_id: uuid, qty: z.number().int().min(1).max(50, 'El máximo es 50 por producto') })).min(1, 'Tu carro está vacío').max(100),
  expected_date: day,
  commune_code: z.string().min(1, 'Elige tu comuna'),
  address_line: z.string().trim().min(4, 'Escribe la calle y el número').max(120),
  address_extra: z.string().trim().max(80),
  delivery_notes: z.string().trim().max(200, 'Las indicaciones son muy largas'),
  contact_name: z.string().trim().min(2, 'Escribe quién recibe').max(80),
  contact_phone: z.string().regex(/^\+569\d{8}$/, 'El teléfono debe tener 8 dígitos después del +56 9'),
  lat: z.number(), lng: z.number(),
  allow_substitutions: z.boolean(),
});
export type OrderInput = z.input<typeof orderSchema>;

export const placeOrder = async (input: OrderInput) => run(() => call<string>('place_order', { p_order: orderSchema.parse(input) }));
export const payTest = async (orderId: string) => run(async () => {
  if ((await call<string>('simulate_payment', { p_order_id: uuid.parse(orderId) })) !== 'confirmed') {
    throw new z.ZodError([{ code: 'custom', path: [], input: null, message: 'El plazo para pagar venció. El pago de prueba se devuelve; haz el pedido de nuevo' }]);
  }
  return null;
});
export const cancelOrder = async (orderId: string) => run(() => call<null>('cancel_order', { p_order_id: uuid.parse(orderId) }));

// Admin
async function planDay(d: string) {
  const data = await call<AdminDay>('admin_day', { p_day: d });
  const { routes, unassigned } = planRoutes(data.depot,
    data.orders.map((o) => ({ id: o.id, lat: o.lat, lng: o.lng, boxes: o.box_count })),
    data.vehicles.map((v) => ({ id: v.id, capacity: v.capacity_boxes })));
  if (unassigned.length) {
    const numbers = data.orders.filter((o) => unassigned.includes(o.id)).map((o) => o.number).join(', ');
    throw new z.ZodError([{ code: 'custom', path: [], input: null, message: `No caben en los camiones los pedidos ${numbers}. Activa otro camión en Ajustes y vuelve a calcular` }]);
  }
  await saveRoutes(d, routes);
}
const saveRoutes = (d: string, routes: PlannedRoute[]) => call<null>('admin_save_routes', {
  p_day: d, p_routes: routes.map((r) => ({ vehicle_id: r.truckId, distance_m: r.distanceM, duration_min: r.durationMin, order_ids: r.stopIds })),
});

export const closeDay = async (d: string) => run(async () => { await call('admin_close_day', { p_day: day.parse(d) }); await planDay(d); return null; });
export const createTestOrders = async () => run(() => call<number>('admin_create_test_orders', { p_count: 8 }));
export const recalculateRoutes = async (d: string) => run(async () => { await planDay(day.parse(d)); return null; });
export const moveOrder = async (d: string, orderId: string, vehicleId: string) => run(async () => {
  const data = await call<AdminDay>('admin_day', { p_day: day.parse(d) });
  uuid.parse(orderId); uuid.parse(vehicleId);
  const routes = data.vehicles.flatMap((v) => {
    const stops = data.orders.filter((o) => (o.id === orderId ? vehicleId : o.vehicle_id) === v.id);
    // Capacidad sin límite aquí: si no cabe, la base responde con el mensaje exacto.
    return planRoutes(data.depot, stops.map((o) => ({ id: o.id, lat: o.lat, lng: o.lng, boxes: o.box_count })), [{ id: v.id, capacity: Infinity }]).routes;
  });
  await saveRoutes(d, routes);
  return null;
});
export const markLabelsPrinted = async (d: string) => run(() => call<null>('admin_mark_labels_printed', { p_day: day.parse(d) }));
export const updateProduct = async (id: string, price: number, available: boolean) =>
  run(() => call<null>('admin_update_product', { p_id: uuid.parse(id), p_price_clp: amount.min(1, 'El precio debe ser mayor que cero').parse(price), p_available: available }));
export const updateCommune = async (code: string, fee: number, active: boolean) =>
  run(() => call<null>('admin_update_commune', { p_code: code, p_fee_clp: amount.parse(fee), p_active: active }));
export const updateVehicle = async (id: string, capacity: number, active: boolean) =>
  run(() => call<null>('admin_update_vehicle', { p_id: uuid.parse(id), p_capacity: z.number().int().min(1).max(500).parse(capacity), p_active: active }));
export const updateSettings = async (cutoff: string, min: number, free: number | null) =>
  run(() => call<null>('admin_update_settings', { p_cutoff: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Escribe la hora como 20:00').parse(cutoff), p_min_order_clp: amount.parse(min), p_free_from_clp: amount.min(1).nullable().parse(free) }));

// Armador y despachador
export const pickItem = async (itemId: string, qty: number, substituteId: string | null) =>
  run(() => call<null>('pick_item', { p_item_id: uuid.parse(itemId), p_picked_qty: z.number().int().parse(qty), p_substitute_id: uuid.nullable().parse(substituteId) }));

async function withPhoto<T>(photo: string | null, work: (name: string | null) => Promise<T>): Promise<T> {
  const m = photo && photo.length < 900_000 ? /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(photo) : null;
  if (!m) return work(null);
  const name = `${randomUUID()}.jpg`;
  const result = await work(name);
  // El escaneo ya vale: si la foto de respaldo no se guarda, no se pide repetirlo.
  await call<boolean>('save_scan_photo', { p_path: name, p_data: m[1]! }).catch(() => {});
  return result;
}
export type PackedScan = { order_number: number; box_index: number; box_count: number; boxes_left: number; already_scanned: boolean; vehicle_name: string; driver_name: string; position: number };
export type DeliveredScan = { order_id: string; order_number: number; box_index: number; box_count: number; boxes_left: number; already_scanned: boolean; route_finished: boolean };
const code = z.string().trim().min(1, 'Escribe el código de la caja').max(80);
export const scanPacked = async (c: string, photo: string | null) =>
  run(() => withPhoto(photo, (p) => call<PackedScan>('scan_packed', { p_code: code.parse(c), p_photo_path: p })));
export const scanDelivered = async (c: string, photo: string | null, at: { lat: number; lng: number } | null) =>
  run(() => withPhoto(photo, (p) => call<DeliveredScan>('scan_delivered', { p_code: code.parse(c), p_photo_path: p, p_lat: at?.lat ?? null, p_lng: at?.lng ?? null })));
export const startRoute = async (id: string) => run(() => call<null>('start_route', { p_route_id: uuid.parse(id) }));
export const failDelivery = async (id: string, reason: string) => run(() => call<null>('fail_delivery', { p_order_id: uuid.parse(id), p_reason: reason }));
export async function reportPosition(routeId: string, lat: number, lng: number, accuracy: number | null): Promise<Result> {
  try {
    await call('report_position', { p_route_id: uuid.parse(routeId), p_lat: z.number().parse(lat), p_lng: z.number().parse(lng), p_accuracy: accuracy });
    return { ok: true, data: null };
  } catch (e) { return { ok: false, error: e instanceof DbError ? e.message : 'No se pudo enviar la ubicación' }; }
}
