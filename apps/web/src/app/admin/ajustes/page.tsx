import type { Metadata } from 'next';
import { byName } from '@/lib/format';
import type { AdminSettings } from '@/lib/types';
import { updateCommune, updateVehicle } from '@/server/actions';
import { call } from '@/server/session';
import { EditRow } from '../EditRow';
import { Rules } from './Rules';
export const metadata: Metadata = { title: 'Ajustes' };
export default async function Page() {
  const s = await call<AdminSettings>('admin_settings');
  return <div className="max-w-3xl"><h1 className="mb-5 text-2xl font-bold">Ajustes</h1>
    <h2 className="mb-3 text-xl font-bold">Pedidos</h2><Rules cutoff={s.cutoff_time.slice(0, 5)} min={s.min_order_clp} free={s.free_delivery_from_clp} />
    <h2 className="mt-10 text-xl font-bold">Comunas y despacho</h2><p className="mt-1">Solo se puede pedir en las comunas activas.</p><ul className="divide-y divide-line">{[...s.communes].sort(byName).map((c) => <EditRow key={c.code} name={c.name} prefix="$" label="Despacho" value={c.delivery_fee_clp} on={c.active} onText="Activa" action={updateCommune.bind(null, c.code)} />)}</ul>
    <h2 className="mt-10 text-xl font-bold">Camiones</h2><p className="mt-1">Las cajas que caben definen el cupo de pedidos de cada día.</p><ul className="divide-y divide-line">{s.vehicles.map((v) => <EditRow key={v.id} name={v.name} detail={v.driver_name ?? 'Sin despachador'} label="Cajas" value={v.capacity_boxes} on={v.active} onText="Activo" action={updateVehicle.bind(null, v.id)} />)}</ul></div>;
}
