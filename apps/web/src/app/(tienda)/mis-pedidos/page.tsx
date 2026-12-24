import type { Metadata } from 'next';
import Link from 'next/link';
import { clp, STATUS_LABEL, type OrderStatus } from '@veguitapp/shared';
import { fmtDay, plural } from '@/lib/format';
import { call, requireRole } from '@/server/session';
export const metadata: Metadata = { title: 'Mis pedidos' };
type Row = { id: string; number: number; status: OrderStatus; delivery_date: string; total_clp: number; item_count: number };
export default async function Page() {
  await requireRole('client', '/mis-pedidos');
  // El que va en camino es el que el cliente viene a buscar: va primero.
  const orders = (await call<Row[]>('my_orders')).sort((a, b) => Number(b.status === 'on_route') - Number(a.status === 'on_route'));
  return (
    <div className="px-4 pt-5">
      <h1 className="mb-4 text-2xl font-bold">Mis pedidos</h1>
      {orders.length === 0 && <><p className="mb-6">Todavía no has pedido nada.</p><Link href="/" className="btn-main">Ir a la feria</Link></>}
      <ul className="divide-y divide-line">{orders.map((o) => (
        <li key={o.id}><Link href={`/mis-pedidos/${o.id}`} className="flex items-center justify-between gap-4 py-4 hover:bg-mist">
          <span><strong className="block text-lg">{STATUS_LABEL[o.status]}</strong><span className="text-soft">{fmtDay(o.delivery_date)} · {plural(o.item_count, 'producto', 'productos')} · N.º {o.number}</span></span>
          <span className="font-semibold tabular-nums">{clp(o.total_clp)}</span></Link></li>))}</ul>
    </div>
  );
}
