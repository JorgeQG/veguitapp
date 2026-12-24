'use client';
import { useState, useTransition } from 'react';
import { ProductPhoto } from '@/components/ProductPhoto';
import { Scanner } from '@/components/Scanner';
import { Notice, Sheet, Stepper } from '@/components/ui';
import { plural } from '@/lib/format';
import type { PackerOrder, Product } from '@/lib/types';
import { pickItem, scanPacked, type PackedScan } from '@/server/actions';

export function Packing({ day, orders, products }: { day: string; orders: PackerOrder[]; products: Product[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [done, setDone] = useState<PackedScan | null>(null);
  const [short, setShort] = useState<{ id: string; found: number; sub: string | null } | null>(null);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const order = orders.find((o) => o.id === openId);
  const left = orders.filter((o) => o.status === 'to_pack');
  const pick = (id: string, qty: number, sub: string | null = null) => start(async () => { const r = await pickItem(id, qty, sub); setError(r.ok ? '' : r.error); if (r.ok) setShort(null); });
  const scanner = <Scanner open={scanning} onClose={() => setScanning(false)} title="Escanea la caja armada" onCode={async (code, photo) => {
    const r = await scanPacked(code, photo);
    if (!r.ok) return r.error;
    setScanning(false); setDone(r.data); return null;
  }} />;
  const result = <Sheet open={!!done} onClose={() => { if (done?.boxes_left === 0) setOpenId(null); setDone(null); }} title={done?.already_scanned ? 'Esta caja ya estaba escaneada' : 'Caja lista'}>
    {done && <div className="text-center">
      <p>Pedido {done.order_number}, caja {done.box_index} de {done.box_count}. Déjala en:</p>
      <div className="my-5 bg-sign px-4 py-6"><p className="font-sign text-4xl">{done.vehicle_name}</p><p className="mt-2 text-2xl font-bold">Parada {done.position}</p><p className="mt-1">{done.driver_name}</p></div>
      <p className="mb-5 font-semibold">{done.boxes_left ? `Falta escanear ${plural(done.boxes_left, 'caja', 'cajas')} de este pedido.` : 'Pedido completo.'}</p>
      {done.boxes_left > 0 && <button type="button" className="btn-main w-full" onClick={() => { setDone(null); setScanning(true); }}>Escanear la siguiente</button>}
    </div>}
  </Sheet>;

  if (order) {
    const unchecked = order.items.filter((i) => i.picked_qty === null).length;
    const item = order.items.find((i) => i.id === short?.id);
    return (
      <>
        <button type="button" onClick={() => setOpenId(null)} className="min-h-11 font-semibold text-leaf underline underline-offset-4">Volver a la lista</button>
        <h1 className="text-2xl font-bold">Pedido {order.number}, {order.first_name}</h1>
        <p className="mb-4 text-soft">{plural(order.boxes.length, 'caja', 'cajas')} · {order.allow_substitutions ? 'Acepta reemplazos' : 'No acepta reemplazos'}</p>
        <ul className="divide-y divide-line">{order.items.map((i) => {
          const full = i.picked_qty === i.qty, partial = i.picked_qty !== null && !full;
          return <li key={i.id} className="flex items-center gap-3 py-2">
            <button type="button" disabled={pending || order.status !== 'to_pack'} aria-pressed={full} onClick={() => pick(i.id, i.qty)} className="flex min-h-16 flex-1 items-center gap-3 text-left">
              <span aria-hidden="true" className={`grid size-9 shrink-0 place-items-center rounded-lg border-2 text-xl font-bold ${full ? 'border-leaf bg-leaf text-white' : partial ? 'border-bad text-bad' : 'border-[#7d8b7a]'}`}>{full ? '✓' : partial ? i.picked_qty : ''}</span>
              <ProductPhoto slug={i.slug} className="size-12 shrink-0" />
              <span><strong className="block text-lg leading-tight">{i.qty} × {i.product_name}</strong><span className="text-soft">{i.unit_label}</span>
                {partial && <span className="block text-sm font-semibold text-bad">{i.substitute_name ? `Falta ${i.qty - i.picked_qty!}, va ${i.substitute_name}` : `Falta ${i.qty - i.picked_qty!}`}</span>}</span>
            </button>
            {order.status === 'to_pack' && <button type="button" className="btn-plain px-3" onClick={() => { setError(''); setShort({ id: i.id, found: 0, sub: null }); }}>Falta</button>}
          </li>;
        })}</ul>
        {error && !short && <Notice bad>{error}</Notice>}
        <div className="fixed inset-x-0 bottom-0 border-t border-line bg-white p-4"><div className="mx-auto max-w-3xl">
          <button type="button" className="btn-main min-h-14 w-full text-lg" disabled={unchecked > 0 || pending} onClick={() => setScanning(true)}>{unchecked ? `Falta revisar ${plural(unchecked, 'producto', 'productos')}` : 'Escanear QR de la caja'}</button></div></div>
        <Sheet open={!!short} onClose={() => setShort(null)} title={item ? `Falta ${item.product_name}` : ''}>
          {short && item && <div className="grid gap-5">
            <div className="flex items-center justify-between gap-3"><span>¿Cuántos encontraste de {item.qty}?</span><Stepper label={item.product_name} qty={short.found} max={item.qty - 1} onChange={(found) => setShort({ ...short, found })} /></div>
            {order.allow_substitutions ? <fieldset><legend className="mb-2 font-semibold">Reemplazar lo que falta por</legend><div className="max-h-64 overflow-y-auto border-y border-line">
              {[{ id: null, name: 'Nada, se devuelve el dinero', unit_label: '' }, ...products.filter((p) => p.id !== item.product_id && p.category === item.category)].map((p) => <label key={p.id ?? 'none'} className="flex min-h-12 items-center gap-3"><input type="radio" name="sub" checked={short.sub === p.id} onChange={() => setShort({ ...short, sub: p.id })} className="size-5 accent-leaf" /><span>{p.name} <span className="text-soft">{p.unit_label}</span></span></label>)}</div></fieldset>
              : <p>El cliente no acepta reemplazos: se le devuelve lo que falte.</p>}
            {error && <Notice bad>{error}</Notice>}
            <button type="button" className="btn-main" disabled={pending} onClick={() => pick(item.id, short.found, short.sub)}>Guardar</button>
          </div>}
        </Sheet>
        {scanner}{result}
      </>
    );
  }
  return (
    <>
      <h1 className="text-2xl font-bold">{left.length ? `${plural(left.length, 'pedido', 'pedidos')} por armar` : 'Todo armado'}</h1>
      <p className="mb-4 text-soft">Para el {day}. Van en orden de carga: primero lo que se entrega al final.</p>
      <ul className="divide-y divide-line">{[...left, ...orders.filter((o) => o.status === 'packed')].map((o) => <li key={o.id}><button type="button" onClick={() => { setError(''); setOpenId(o.id); }} className="flex min-h-16 w-full items-center justify-between gap-3 py-3 text-left hover:bg-mist">
        <span><strong className="block text-lg">Pedido {o.number}, {o.first_name}</strong><span className="text-soft">{plural(o.items.length, 'producto', 'productos')} · {plural(o.boxes.length, 'caja', 'cajas')}</span></span>
        <span className={`text-right font-semibold ${o.status === 'packed' ? 'text-leaf' : ''}`}>{o.status === 'packed' ? `${o.vehicle_name}, parada ${o.position}` : o.boxes.some((b) => b.packed_at) ? 'A medias' : 'Armar'}</span></button></li>)}</ul>
      {scanner}{result}
    </>
  );
}
