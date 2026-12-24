import Link from 'next/link';
import { clp, FAILURE_LABEL, STATUS_LABEL } from '@veguitapp/shared';
import { ActionButton, AutoRefresh, Notice } from '@/components/ui';
import { fmtCutoff, fmtDay, fmtTime, plural } from '@/lib/format';
import type { AdminDay, AdminOrder } from '@/lib/types';
import { closeDay, createTestOrders, moveOrder, recalculateRoutes } from '@/server/actions';
import { loadDay } from '@/server/admin-day';
import { DayPicker, NoOrders } from './DayPicker';

function Order({ o, day, canMove }: { o: AdminOrder; day: AdminDay; canMove: boolean }) {
  return (
    <li><details className="group"><summary className="flex min-h-14 list-none items-center gap-3 py-2 hover:bg-mist">
      <span className="w-8 shrink-0 text-center text-lg font-bold tabular-nums">{o.position ?? ''}</span>
      <span className="min-w-0 flex-1"><strong>{o.number}</strong> {o.contact_name}<span className="block truncate text-soft">{o.address_line}, {o.commune_name}</span></span>
      <span className="text-right"><span className={`block font-semibold ${o.status === 'delivery_failed' ? 'text-bad' : ''}`}>{STATUS_LABEL[o.status]}</span><span className="tabular-nums text-soft">{clp(o.total_clp)}</span></span></summary>
      <div className="grid gap-4 pb-5 pl-11 sm:grid-cols-2">
        <ul>{o.items.map((i) => <li key={i.id}>{i.qty} × {i.product_name} <span className="text-soft">{i.unit_label}</span>{i.picked_qty !== null && i.picked_qty < i.qty && <span className="font-semibold text-bad"> · faltó {i.qty - i.picked_qty}{i.substitute_name && `, va ${i.substitute_name}`}</span>}</li>)}</ul>
        <div className="grid content-start gap-2"><p>{[o.address_line, o.address_extra, o.commune_name].filter(Boolean).join(', ')}<br /><a className="underline" href={`tel:${o.contact_phone}`}>{o.contact_phone}</a>{o.delivery_notes && <><br />{o.delivery_notes}</>}</p>
          <p className="text-soft">{o.allow_substitutions ? 'Acepta reemplazos' : 'No acepta reemplazos'}{o.failure_reason && ` · ${FAILURE_LABEL[o.failure_reason]}`}{o.refund_clp ? ` · Devolución pendiente ${clp(o.refund_clp)}` : ''}</p>
          {o.boxes.map((b) => <p key={b.id}>Caja {b.index} ({b.short_code}): {b.delivered_at ? `despachada ${fmtTime(b.delivered_at)}` : b.packed_at ? `armada ${fmtTime(b.packed_at)}` : 'sin armar'}{b.photos.map((p) => <a key={p.path} className="ml-2 underline" href={`/api/foto/${p.path}`} target="_blank">foto {p.kind === 'packed' ? 'de armado' : 'de entrega'}</a>)}</p>)}
          {canMove && day.vehicles.filter((v) => v.id !== o.vehicle_id).map((v) => <ActionButton key={v.id} className="btn-plain" action={moveOrder.bind(null, day.day, o.id, v.id)}>Pasar al {v.name}</ActionButton>)}</div>
      </div></details></li>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  const { days, data, testMode } = await loadDay(searchParams);
  const addTest = testMode && <div className="mt-4 max-w-xl"><ActionButton className="btn-plain" action={createTestOrders} busy="Creando pedidos">Prueba: agregar 8 pedidos ficticios</ActionButton></div>;
  if (!data) return <><AutoRefresh seconds={10} /><NoOrders />{addTest}</>;
  const orders = data.orders.filter((o) => o.status !== 'pending_payment');
  const unpaid = data.orders.length - orders.length;
  const n = (...s: string[]) => orders.filter((o) => s.includes(o.status)).length;
  const canMove = data.closed && data.routes.length > 0 && data.routes.every((r) => r.status === 'planned');
  const stale = orders.some((o) => o.boxes.some((b) => b.label_stale));
  return (
    <>
      <AutoRefresh seconds={10} /><DayPicker days={days} current={data.day} path="/admin" />
      <h1 className="text-2xl font-bold first-letter:uppercase">{fmtDay(data.day)}</h1>
      <p className="mb-5 mt-1 text-lg">{data.closed ? `${plural(orders.length, 'pedido', 'pedidos')}: ${n('to_pack')} por armar, ${n('packed')} listos para salir, ${n('on_route')} en camino, ${n('delivered')} despachados${n('delivery_failed') ? `, ${n('delivery_failed')} sin entregar` : ''}.`
        : `${plural(orders.length, 'pedido pagado', 'pedidos pagados')}${unpaid ? ` y ${unpaid} por pagar` : ''}. Quedan ${plural(data.free_boxes, 'caja', 'cajas')} de cupo.`}</p>
      {!data.closed && <section className="mb-6 max-w-xl"><p className="mb-3">Se reciben pedidos hasta el {fmtCutoff(data.cutoff_at)}.{testMode && ' En modo de prueba puedes cerrar antes.'}</p>
        <ActionButton action={closeDay.bind(null, data.day)} busy="Calculando rutas" confirm={`Ya no entran más pedidos para el ${fmtDay(data.day)}. Los que estén sin pagar se vencen.`}>Cerrar pedidos y calcular rutas</ActionButton>{addTest}</section>}
      {data.closed && data.routes.length === 0 && <section className="mb-6 grid max-w-xl gap-3"><Notice bad>El día está cerrado, pero no tiene rutas. Revisa que los camiones activos alcancen.</Notice><ActionButton action={recalculateRoutes.bind(null, data.day)}>Calcular rutas</ActionButton></section>}
      {stale && <div className="mb-6"><Notice bad>Hay etiquetas impresas con un camión o parada que ya cambió. <Link className="font-semibold underline" href={`/admin/etiquetas?dia=${data.day}`}>Reimprimir</Link></Notice></div>}
      {data.routes.map((r) => { const list = orders.filter((o) => o.vehicle_id === r.vehicle_id).sort((a, b) => a.position! - b.position!); return (
        <section key={r.id} className="mb-8"><h2 className="text-xl font-bold">{r.vehicle_name} <span className="font-normal text-soft">{r.driver_name}</span></h2>
          <p className="mb-2 text-soft">{list.reduce((s, o) => s + o.box_count, 0)} de {r.capacity_boxes} cajas · {(r.distance_m / 1000).toFixed(1).replace('.', ',')} km · {r.duration_min} min estimados · {{ planned: 'Sin salir', in_progress: 'En ruta', finished: 'Terminada' }[r.status]}</p>
          <ul className="divide-y divide-line border-y border-line">{list.map((o) => <Order key={o.id} o={o} day={data} canMove={canMove} />)}</ul></section>); })}
      {data.routes.length === 0 && <ul className="divide-y divide-line border-y border-line">{orders.map((o) => <Order key={o.id} o={o} day={data} canMove={false} />)}</ul>}
      {canMove && <div className="max-w-xl"><ActionButton className="btn-plain" action={recalculateRoutes.bind(null, data.day)} confirm="Se vuelven a repartir todos los pedidos y se pierden los cambios hechos a mano.">Recalcular todas las rutas</ActionButton></div>}
    </>
  );
}
