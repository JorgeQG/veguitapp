import 'server-only';
import type { AdminDay, Shop } from '@/lib/types';
import { expireOrders } from './db';
import { call, requireRole } from './session';

export type DayRow = { day: string; orders: number; closed: boolean };
/** El día elegido en la dirección o, si no hay, el más reciente con pedidos. */
export async function loadDay(searchParams: Promise<{ dia?: string }>) {
  await requireRole('admin', '/admin');
  await expireOrders();
  const [{ dia }, days, shop] = await Promise.all([searchParams, call<DayRow[]>('admin_days'), call<Shop>('get_shop')]);
  const day = dia && /^\d{4}-\d{2}-\d{2}$/.test(dia) ? dia : days[0]?.day;
  return { days, testMode: shop.test_mode, data: day ? await call<AdminDay>('admin_day', { p_day: day }) : null };
}
