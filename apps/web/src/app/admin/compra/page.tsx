import type { Metadata } from 'next';
import { ProductPhoto } from '@/components/ProductPhoto';
import { fmtDay, plural } from '@/lib/format';
import { loadDay } from '@/server/admin-day';
import { call } from '@/server/session';
import { DayPicker, NoOrders } from '../DayPicker';
export const metadata: Metadata = { title: 'Lista de compra' };
type Row = { id: string; slug: string; name: string; category: string; unit_label: string; qty: number; orders: number };
export default async function Page({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  const { days, data } = await loadDay(searchParams);
  if (!data) return <NoOrders />;
  const rows = await call<Row[]>('purchase_list', { p_day: data.day });
  return <><DayPicker days={days} current={data.day} path="/admin/compra" /><h1 className="text-2xl font-bold">Comprar para el {fmtDay(data.day)}</h1>
    <p className="mb-5 mt-1 text-lg">{data.closed ? 'Lista final: el día está cerrado.' : 'Todavía pueden entrar pedidos. La lista final sale al cerrar el día.'}</p>
    {[...new Set(rows.map((r) => r.category))].map((c) => <section key={c} className="mb-6"><h2 className="text-lg font-bold first-letter:uppercase">{c}</h2><ul className="max-w-2xl divide-y divide-line">{rows.filter((r) => r.category === c).map((r) => <li key={r.id + r.unit_label} className="flex items-center gap-3 py-2"><ProductPhoto slug={r.slug} className="size-11" /><span className="flex-1"><strong>{r.name}</strong> <span className="text-soft">en {plural(r.orders, 'pedido', 'pedidos')}</span></span><span className="text-right text-lg"><strong className="tabular-nums">{r.qty}</strong> × {r.unit_label}</span></li>)}</ul></section>)}</>;
}
