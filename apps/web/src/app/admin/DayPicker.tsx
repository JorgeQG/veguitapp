import Link from 'next/link';
import { fmtDay } from '@/lib/format';
import type { DayRow } from '@/server/admin-day';
export function DayPicker({ days, current, path }: { days: DayRow[]; current: string; path: string }) {
  if (days.length < 2) return null;
  return <nav aria-label="Día" className="no-print mb-4 flex gap-2 overflow-x-auto pb-1">{days.map((d) => <Link key={d.day} href={`${path}?dia=${d.day}`} aria-current={d.day === current ? 'date' : undefined} className="flex min-h-11 items-center whitespace-nowrap rounded-xl border border-line px-4 aria-[current=date]:border-leaf aria-[current=date]:bg-mist aria-[current=date]:font-bold">{fmtDay(d.day)} ({d.orders})</Link>)}</nav>;
}
export const NoOrders = () => <><h1 className="mb-2 text-2xl font-bold">Todavía no hay pedidos pagados</h1><p>Cuando un cliente pague, su pedido aparece aquí sin recargar.</p></>;
