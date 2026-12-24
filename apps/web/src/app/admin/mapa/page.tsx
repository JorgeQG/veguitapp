import type { Metadata } from 'next';
import { LiveMap, type Line, type Marker } from '@/components/Map';
import { AutoRefresh, Notice } from '@/components/ui';
import { ago, fmtDay } from '@/lib/format';
import { loadDay } from '@/server/admin-day';
import { DayPicker, NoOrders } from '../DayPicker';
export const metadata: Metadata = { title: 'Mapa' };
const COLORS = ['#14613a', '#1d4e89', '#8a4b08', '#7a2e6b', '#3d4a52', '#a33b20'];
export default async function Page({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  const { days, data } = await loadDay(searchParams);
  if (!data) return <NoOrders />;
  const markers: Marker[] = [{ id: 'depot', ...data.depot, text: 'V', title: data.depot.name, color: '#51604f' }];
  const lines: Line[] = [];
  const rows = data.routes.map((r, i) => {
    const color = COLORS[i % COLORS.length]!;
    const stops = data.orders.filter((o) => o.vehicle_id === r.vehicle_id).sort((a, b) => a.position! - b.position!);
    for (const o of stops) markers.push({ id: o.id, lat: o.lat, lng: o.lng, text: String(o.position), title: `${r.vehicle_name}, parada ${o.position}: ${o.address_line}`, color: o.status === 'delivery_failed' ? '#b3261e' : o.status === 'delivered' ? '#8a9787' : color });
    lines.push({ id: `${r.id}-plan`, color, dashed: true, points: [[data.depot.lat, data.depot.lng], ...stops.map((o) => [o.lat, o.lng] as [number, number])] });
    lines.push({ id: `${r.id}-real`, color, points: r.track });
    const at = r.track.at(-1);
    if (at && r.status === 'in_progress') markers.push({ id: `truck-${r.id}`, lat: at[0], lng: at[1], text: r.vehicle_name, title: r.driver_name, color: '#1c2a21', size: 66 });
    return { r, color, done: stops.filter((o) => o.status === 'delivered').length, failed: stops.filter((o) => o.status === 'delivery_failed').length, total: stops.length };
  });
  return <><AutoRefresh seconds={5} /><DayPicker days={days} current={data.day} path="/admin/mapa" /><h1 className="mb-4 text-2xl font-bold">Recorridos del {fmtDay(data.day)}</h1>
    {rows.length === 0 ? <Notice>Las rutas aparecen al cerrar los pedidos del día.</Notice> : <div className="grid gap-5 lg:grid-cols-[1fr_20rem]"><div className="overflow-hidden rounded-xl"><LiveMap className="h-[60dvh]" center={data.depot} markers={markers} lines={lines} /></div>
      <div><ul className="divide-y divide-line">{rows.map(({ r, color, done, failed, total }) => <li key={r.id} className="py-3"><p className="flex items-center gap-2 text-lg font-bold"><span className="size-4 rounded-full" style={{ background: color }} />{r.vehicle_name}</p><p>{r.driver_name}</p><p>{r.status === 'planned' ? `Sin salir, ${total} entregas` : `${done} de ${total} despachados${failed ? `, ${failed} sin entregar` : ''}`}</p>
        {r.status === 'in_progress' && <p className={r.last_position_at ? 'text-soft' : 'font-semibold text-bad'}>{r.last_position_at ? `Ubicación de ${ago(r.last_position_at)}` : 'No está compartiendo ubicación'}</p>}</li>)}</ul>
        <p className="mt-4 text-sm text-soft">Línea continua: lo que recorrió. Puntos: orden planificado, en línea recta.</p></div></div>}</>;
}
