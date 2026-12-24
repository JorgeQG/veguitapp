import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { clp, FAILURE_LABEL, type OrderStatus } from '@veguitapp/shared';
import { LiveMap } from '@/components/Map';
import { ActionButton, AutoRefresh, Notice } from '@/components/ui';
import { ago, fmtDay, fmtTime, plural } from '@/lib/format';
import type { MyOrder, Shop } from '@/lib/types';
import { cancelOrder, payTest } from '@/server/actions';
import { call, requireRole } from '@/server/session';
export const metadata: Metadata = { title: 'Tu pedido' };

const HEAD: Record<OrderStatus, string> = {
  pending_payment: 'Falta pagar tu pedido', expired: 'Se venció el plazo para pagar', paid: 'Tu pedido está confirmado', to_pack: 'Estamos armando tu caja',
  packed: 'Tu caja está lista para salir', on_route: 'Tu pedido va en camino', delivered: 'Tu pedido fue entregado', delivery_failed: 'No pudimos entregar tu pedido', cancelled: 'Cancelaste este pedido',
};
const STEPS: [OrderStatus, string][] = [['paid', 'Pagado'], ['to_pack', 'Armando'], ['packed', 'Listo'], ['on_route', 'En camino'], ['delivered', 'Entregado']];

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireRole('client', `/mis-pedidos/${id}`);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [o, shop] = await Promise.all([call<MyOrder | null>('my_order', { p_order_id: id }), call<Shop>('get_shop')]);
  if (!o) notFound();
  const step = STEPS.findIndex(([s]) => s === o.status);
  const t = o.tracking;
  return (
    <div className="px-4 pt-5">
      {['paid', 'to_pack', 'packed', 'on_route'].includes(o.status) && <AutoRefresh seconds={o.status === 'on_route' ? 5 : 20} />}
      <Link href="/mis-pedidos" className="inline-flex min-h-11 items-center font-semibold text-leaf underline underline-offset-4">Mis pedidos</Link>
      <h1 className="text-2xl font-bold">{HEAD[o.status]}</h1>
      <p className="mt-1 text-soft">N.º {o.number} · {fmtDay(o.delivery_date)} en la mañana</p>

      {step >= 0 && <ol className="my-5 grid grid-cols-5 gap-1 text-center text-xs sm:text-sm">{STEPS.map(([s, label], i) => <li key={s} aria-current={i === step ? 'step' : undefined} className={`border-t-4 pt-2 ${i <= step ? 'border-leaf font-semibold' : 'border-line text-soft'}`}>{label}</li>)}</ol>}

      {o.status === 'pending_payment' && <div className="my-5 grid gap-3">
        <Notice>Te guardamos el cupo hasta las {fmtTime(o.payment_deadline)}.</Notice>
        {shop.test_mode ? <><ActionButton action={payTest.bind(null, o.id)} className="btn-main w-full">Pagar {clp(o.total_clp)} (prueba)</ActionButton><p className="text-sm text-soft">Pago simulado: no se cobra nada.</p></> : <Notice bad>El pago en línea todavía no está conectado.</Notice>}
      </div>}
      {o.status === 'delivery_failed' && <Notice bad>Motivo: {FAILURE_LABEL[o.failure_reason ?? ''] ?? 'sin detalle'}. Te vamos a llamar para resolverlo.</Notice>}

      {t && <section className="my-5">
        <p className="text-lg"><strong>{t.stops_before === 0 ? 'Eres la próxima entrega.' : `${plural(t.stops_before, 'entrega', 'entregas')} antes de la tuya.`}</strong> Viene {t.driver_name} en el {t.vehicle_name}.</p>
        <p className="mb-3 text-soft">{t.position ? `Ubicación de ${ago(t.position.recorded_at)}.` : 'El camión todavía no comparte su ubicación.'}</p>
        <div className="overflow-hidden rounded-xl"><LiveMap className="h-80" center={o} markers={[{ id: 'home', lat: o.lat, lng: o.lng, text: 'Tú', title: 'Tu casa', color: '#14613a', size: 32 },
          ...(t.position ? [{ id: 'truck', lat: t.position.lat, lng: t.position.lng, text: 'Camión', title: t.vehicle_name, color: '#1c2a21', size: 58 }] : [])]} /></div>
      </section>}

      <h2 className="mb-1 mt-6 text-lg font-bold">Productos</h2>
      <ul className="divide-y divide-line">{o.items.map((i) => {
        const missing = i.picked_qty === null ? 0 : i.qty - i.picked_qty;
        return <li key={i.id} className="flex justify-between gap-4 py-2"><span>{i.qty} × {i.product_name} <span className="text-soft">({i.unit_label})</span>
          {missing > 0 && <span className="block text-sm font-semibold text-bad">{i.substitute_name ? `${plural(missing, 'reemplazado', 'reemplazados')} por ${i.substitute_name}` : `${plural(missing, 'faltó', 'faltaron')}: te lo devolvemos`}</span>}</span><span className="tabular-nums">{clp(i.unit_price_clp * i.qty)}</span></li>;
      })}</ul>
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1 border-t border-line pt-3 tabular-nums"><dt>Despacho</dt><dd className="text-right">{o.delivery_fee_clp ? clp(o.delivery_fee_clp) : 'Gratis'}</dd><dt className="font-bold">Total</dt><dd className="text-right font-bold">{clp(o.total_clp)}</dd>
        {o.refunds.map((r) => <div key={r.reason + r.amount_clp} className="contents text-leaf"><dt>{r.status === 'done' ? 'Devuelto' : 'Devolución en proceso'}</dt><dd className="text-right">{clp(r.amount_clp)}</dd></div>)}</dl>
      <h2 className="mb-1 mt-6 text-lg font-bold">Entrega</h2>
      <p>{o.address_line}{o.address_extra && `, ${o.address_extra}`}, {o.commune_name}<br />Recibe {o.contact_name}</p>
      {o.can_cancel && <div className="mt-8"><ActionButton className="btn-plain w-full text-bad" action={cancelOrder.bind(null, o.id)} confirm={o.status === 'paid' ? `Se cancela el pedido completo y te devolvemos ${clp(o.total_clp)}.` : 'Se cancela el pedido y se libera el cupo.'}>Cancelar pedido</ActionButton></div>}
    </div>
  );
}
