'use client';
import { useEffect, useRef, useState } from 'react';
import { FAILURE_LABEL } from '@veguitapp/shared';
import { LiveMap } from '@/components/Map';
import { Scanner } from '@/components/Scanner';
import { ActionButton, Notice, Sheet } from '@/components/ui';
import { fmtDay, plural } from '@/lib/format';
import type { DriverRoute } from '@/lib/types';
import { failDelivery, reportPosition, scanDelivered, startRoute } from '@/server/actions';

type Pos = { lat: number; lng: number };

/** Envía la ubicación cada 10 s y mantiene la pantalla encendida mientras la app está abierta. */
function useTracking(routeId: string, active: boolean) {
  const [state, setState] = useState<{ pos: Pos | null; message: string; bad: boolean }>({ pos: null, message: 'Buscando tu ubicación', bad: false });
  const last = useRef(0);
  const send = async (pos: Pos, accuracy: number | null) => {
    last.current = Date.now();
    const r = await reportPosition(routeId, pos.lat, pos.lng, accuracy).catch(() => ({ ok: false as const, error: 'Sin conexión: la ubicación se enviará al volver la señal' }));
    setState({ pos, message: r.ok ? 'El cliente ve tu ubicación. No bloquees el teléfono' : r.error, bad: !r.ok });
  };
  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    if (!active) return;
    let lock: WakeLockSentinel | null = null;
    const keepOn = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {}); };
    keepOn();
    document.addEventListener('visibilitychange', keepOn);
    const end = () => { document.removeEventListener('visibilitychange', keepOn); void lock?.release(); };
    if (!window.isSecureContext || !navigator.geolocation) {
      setState({ pos: null, message: 'La ubicación necesita abrir la app con https', bad: true });
      return end;
    }
    const w = navigator.geolocation.watchPosition(
      (p) => { if (Date.now() - last.current > 10_000) void sendRef.current({ lat: p.coords.latitude, lng: p.coords.longitude }, p.coords.accuracy); },
      (e) => setState((s) => ({ ...s, message: e.code === 1 ? 'Activa el permiso de ubicación para que el cliente vea el camión' : 'No hay señal de GPS', bad: true })),
      { enableHighAccuracy: true, maximumAge: 5000 });
    return () => { navigator.geolocation.clearWatch(w); end(); };
  }, [active, routeId]);
  return { ...state, send };
}

export function Route({ route }: { route: DriverRoute }) {
  const [scanning, setScanning] = useState(false);
  const [failing, setFailing] = useState(false);
  const [note, setNote] = useState('');
  const gps = useTracking(route.id, route.status === 'in_progress');
  const pendingStops = route.stops.filter((s) => s.status === 'on_route');
  const next = pendingStops[0];
  const boxes = route.stops.reduce((n, s) => n + s.boxes.length, 0);
  const notPacked = route.stops.filter((s) => s.status === 'to_pack').length;
  const map = <LiveMap className="h-64" center={route.depot} lines={[{ id: 'plan', color: '#14613a', dashed: true, points: [[route.depot.lat, route.depot.lng], ...route.stops.map((s) => [s.lat, s.lng] as [number, number])] }]}
    markers={[{ id: 'depot', ...route.depot, text: 'V', title: route.depot.name, color: '#51604f' },
      ...route.stops.map((s) => ({ id: s.order_id, lat: s.lat, lng: s.lng, text: String(s.position), title: `Parada ${s.position}`, color: s.status === 'delivered' ? '#8a9787' : s.status === 'delivery_failed' ? '#b3261e' : '#14613a' })),
      ...(gps.pos ? [{ id: 'me', ...gps.pos, text: 'Yo', title: 'Tu ubicación', color: '#1c2a21', size: 36 }] : [])]} />;

  return (
    <>
      {map}
      <div className="px-4 pt-5">
        {route.status === 'planned' && <>
          <h1 className="text-2xl font-bold">{route.vehicle_name}: {plural(route.stops.length, 'entrega', 'entregas')}</h1>
          <p className="mb-5 mt-1 text-soft">{fmtDay(route.delivery_date)} · {plural(boxes, 'caja', 'cajas')} · unos {(route.distance_m / 1000).toFixed(1).replace('.', ',')} km</p>
          {notPacked > 0 && <div className="mb-4"><Notice>Falta armar {plural(notPacked, 'pedido', 'pedidos')} de este camión.</Notice></div>}
          <ActionButton action={startRoute.bind(null, route.id)} className="btn-main min-h-14 w-full text-lg" confirm={`¿Ya cargaste las ${boxes} cajas? Al partir, los clientes empiezan a ver el camión.`}>Iniciar ruta</ActionButton>
        </>}
        {route.status === 'finished' && <><h1 className="text-2xl font-bold">Ruta terminada</h1><p className="mt-1">Entregaste {route.stops.filter((s) => s.status === 'delivered').length} de {route.stops.length} pedidos.</p></>}
        {note && <div className="mt-4"><Notice>{note}</Notice></div>}
        {route.status === 'in_progress' && next && <>
          <p className={`mb-4 text-sm font-semibold ${gps.bad ? 'text-bad' : 'text-soft'}`} role="status">{gps.message}</p>
          <p className="font-semibold text-leaf">Parada {next.position} de {route.stops.length}</p>
          <h1 className="text-3xl font-bold leading-tight">{next.address_line}</h1>
          <p className="text-lg">{[next.address_extra, next.commune_name].filter(Boolean).join(', ')}</p>
          <p className="mt-2 text-lg">{next.contact_name} · {plural(next.boxes.length, 'caja', 'cajas')} <span className="text-soft">({next.boxes.map((b) => b.short_code).join(', ')})</span></p>
          {next.delivery_notes && <p className="mt-2 rounded-xl bg-mist px-4 py-3">{next.delivery_notes}</p>}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <a className="btn-plain" target="_blank" rel="noreferrer" href={`https://waze.com/ul?ll=${next.lat},${next.lng}&navigate=yes`}>Abrir en Waze</a>
            <a className="btn-plain" href={`tel:${next.contact_phone}`}>Llamar</a>
            <button type="button" className="btn-plain col-span-2 text-bad" onClick={() => setFailing(true)}>No se pudo entregar</button>
          </div>
          {route.test_mode && <button type="button" className="mt-3 min-h-11 text-sm font-semibold underline underline-offset-4" onClick={() => {
            const from = gps.pos ?? route.depot;
            void gps.send({ lat: from.lat + (next.lat - from.lat) * 0.5, lng: from.lng + (next.lng - from.lng) * 0.5 }, null);
          }}>Prueba: acercar el camión a esta parada</button>}
          <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white p-4"><div className="mx-auto max-w-3xl"><button type="button" className="btn-main min-h-14 w-full text-lg" onClick={() => setScanning(true)}>Escanear QR y entregar</button></div></div>
        </>}
        <h2 className="mb-1 mt-8 text-lg font-bold">Todas las paradas</h2>
        <ol className="divide-y divide-line">{route.stops.map((s) => <li key={s.order_id} className="flex gap-3 py-3"><span className="w-7 shrink-0 text-lg font-bold tabular-nums">{s.position}</span><span className="flex-1"><strong className="block leading-tight">{s.address_line}</strong><span className="text-soft">{s.commune_name} · Pedido {s.number}</span></span>
          <span className={`text-right text-sm font-semibold ${s.status === 'delivery_failed' ? 'text-bad' : 'text-leaf'}`}>{s.status === 'delivered' ? 'Entregado' : s.status === 'delivery_failed' ? FAILURE_LABEL[s.failure_reason ?? ''] : s.order_id === next?.order_id ? 'Ahora' : ''}</span></li>)}</ol>
      </div>
      <Scanner open={scanning} onClose={() => setScanning(false)} title="Escanea la caja que entregas" onCode={async (code, photo) => {
        const r = await scanDelivered(code, photo, gps.pos);
        if (!r.ok) return r.error;
        const d = r.data;
        setNote(d.already_scanned ? `La caja ${d.box_index} del pedido ${d.order_number} ya estaba entregada.` : d.boxes_left ? `Pedido ${d.order_number}: falta escanear ${plural(d.boxes_left, 'caja', 'cajas')}.` : `Pedido ${d.order_number} despachado.`);
        if (d.boxes_left > 0) return `Caja ${d.box_index} lista. Escanea la siguiente`;
        setScanning(false); return null;
      }} />
      <Sheet open={failing} onClose={() => setFailing(false)} title="¿Qué pasó?">
        {next && <div className="grid gap-3"><p>Llama a {next.contact_name} antes de marcarlo. No se puede deshacer.</p>{Object.entries(FAILURE_LABEL).map(([k, label]) => <ActionButton key={k} className="btn-plain w-full" action={failDelivery.bind(null, next.order_id, k)} onDone={() => { setFailing(false); setNote(`Pedido ${next.number} marcado: ${label}.`); }}>{label}</ActionButton>)}</div>}
      </Sheet>
    </>
  );
}
