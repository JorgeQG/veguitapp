'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { clp, estimateCart } from '@veguitapp/shared';
import { LiveMap } from '@/components/Map';
import { ProductPhoto } from '@/components/ProductPhoto';
import { Field, Notice, Sheet, Stepper } from '@/components/ui';
import { clearCart, setQty, useCart } from '@/lib/cart';
import { byName, fmtDay, plain } from '@/lib/format';
import type { Commune, Shop } from '@/lib/types';
import { placeOrder } from '@/server/actions';

export function Checkout({ shop, signedIn }: { shop: Shop; signedIn: boolean }) {
  const cart = useCart();
  const router = useRouter();
  const [commune, setCommune] = useState<Commune | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [f, setF] = useState({ address_line: '', address_extra: '', contact_name: '', phone: '', delivery_notes: '' });
  const [subs, setSubs] = useState(false);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const bind = (k: keyof typeof f) => ({ value: f[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }) });

  const inCart = shop.products.filter((p) => cart[p.id]);
  const gone = inCart.filter((p) => !p.available);
  const lines = inCart.filter((p) => p.available).map((p) => ({ ...p, qty: cart[p.id]! }));
  const sum = estimateCart(lines, shop, commune?.delivery_fee_clp ?? null);

  if (inCart.length === 0) return (
    <section className="px-4 py-10"><h1 className="mb-2 text-2xl font-bold">Tu carro está vacío</h1><p className="mb-6">Elige tus verduras y vuelve aquí para pedirlas.</p><Link href="/" className="btn-main">Ir a la feria</Link></section>
  );

  const submit = () => {
    if (gone.length) return setError(`Saca del carro lo que hoy no hay: ${gone.map((p) => p.name).join(', ')}`);
    if (!commune) return setError('Elige tu comuna');
    if (!pin) return setError('Toca el mapa para marcar tu puerta');
    if (!shop.delivery_date) return setError('No quedan días de despacho con cupo');
    const { phone, ...rest } = f;
    start(async () => {
      const r = await placeOrder({ ...rest, ...pin, contact_phone: `+569${phone.replace(/\D/g, '')}`, commune_code: commune.code, allow_substitutions: subs,
        expected_date: shop.delivery_date!, items: lines.map((l) => ({ product_id: l.id, qty: l.qty })) });
      if (!r.ok) { setError(r.error); router.refresh(); return; }
      router.push(`/mis-pedidos/${r.data}`);
      clearCart();
    });
  };

  return (
    <div className="px-4 pt-5">
      <h1 className="text-2xl font-bold">Tu carro</h1>
      {shop.delivery_date && <p className="mt-1">Llega el <strong>{fmtDay(shop.delivery_date)}</strong> en la mañana.</p>}
      <ul className="my-4 divide-y divide-line">
        {inCart.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-3">
            <ProductPhoto slug={p.slug} className="size-14 shrink-0" />
            <div className="min-w-0 flex-1"><p className="font-semibold leading-tight">{p.name}</p><p className="text-sm text-soft">{p.available ? `${p.unit_label} · ${clp(p.price_clp * cart[p.id]!)}` : 'Hoy no hay'}</p></div>
            {p.available ? <Stepper qty={cart[p.id]!} label={p.name} onChange={(n) => setQty(p.id, n)} /> : <button type="button" className="btn-plain" onClick={() => setQty(p.id, 0)}>Sacar</button>}
          </li>
        ))}
      </ul>
      {sum.missingForMin > 0 && <Notice>Te faltan {clp(sum.missingForMin)} para la compra mínima de {clp(shop.min_order_clp)}. <Link href="/" className="font-semibold underline">Agregar más</Link></Notice>}

      <h2 className="mb-3 mt-8 text-xl font-bold">¿A dónde lo llevamos?</h2>
      <div className="grid gap-4">
        <div>
          <span className="mb-1 block text-sm font-semibold" id="comuna">Comuna</span>
          <button type="button" aria-describedby="comuna" onClick={() => setChoosing(true)} className="flex min-h-12 w-full items-center justify-between rounded-xl border border-[#7d8b7a] px-4 text-left"><span className={commune ? '' : 'text-soft'}>{commune?.name ?? 'Elige tu comuna'}</span><span className="font-semibold text-leaf">{commune ? 'Cambiar' : 'Ver lista'}</span></button>
        </div>
        <Field label="Calle y número" autoComplete="address-line1" maxLength={120} {...bind('address_line')} />
        <Field label="Depto, casa o block (opcional)" autoComplete="address-line2" maxLength={80} {...bind('address_extra')} />
        {commune && <div>
          <p className="mb-1 text-sm font-semibold">Marca tu puerta en el mapa</p>
          <p className="mb-2 text-sm text-soft">Tócalo o arrastra el punto. El despachador llega ahí.</p>
          <div className="overflow-hidden rounded-xl"><LiveMap center={commune} onPick={setPin} markers={pin ? [{ id: 'home', ...pin, text: '', title: 'Tu puerta', color: '#14613a' }] : []} /></div>
        </div>}
        <Field label="¿Quién recibe?" autoComplete="name" maxLength={80} {...bind('contact_name')} />
        <Field label="Teléfono" prefix="+56 9" type="tel" inputMode="numeric" autoComplete="off" maxLength={9} {...bind('phone')} />
        <Field label="Indicaciones para llegar (opcional)" maxLength={200} {...bind('delivery_notes')} />
        <label className="flex items-start gap-3 py-2"><input type="checkbox" checked={subs} onChange={(e) => setSubs(e.target.checked)} className="mt-0.5 size-6 shrink-0 accent-leaf" /><span><strong>Si falta algo, reemplácenlo por algo parecido.</strong><span className="block text-sm text-soft">Nunca pagas más. Si no lo marcas, te devolvemos lo que falte.</span></span></label>
      </div>

      <dl className="my-6 grid grid-cols-[1fr_auto] gap-y-2 border-t border-line pt-4 tabular-nums">
        <dt>Productos</dt><dd className="text-right">{clp(sum.subtotal)}</dd>
        <dt>Despacho</dt><dd className="text-right">{sum.delivery === null ? 'Según comuna' : sum.delivery === 0 ? 'Gratis' : clp(sum.delivery)}</dd>
        <dt className="text-xl font-bold">Total</dt><dd className="text-right text-xl font-bold">{clp(sum.total)}</dd>
      </dl>
      {error && <div className="mb-4"><Notice bad>{error}</Notice></div>}
      {signedIn ? <button type="button" className="btn-main w-full" disabled={pending || sum.missingForMin > 0} onClick={submit}>{pending ? 'Reservando tu pedido' : 'Continuar al pago'}</button>
        : <Link href="/ingresar?next=/pedido" className="btn-main w-full">Ingresar para pedir</Link>}

      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Tu comuna">
        <CommunePicker communes={shop.communes} onChoose={(c) => { if (c.code !== commune?.code) setPin(null); setCommune(c); setChoosing(false); setError(''); }} />
      </Sheet>
    </div>
  );
}

function CommunePicker({ communes, onChoose }: { communes: Commune[]; onChoose: (c: Commune) => void }) {
  const [q, setQ] = useState('');
  const found = [...communes].sort(byName).filter((c) => plain(c.name).includes(plain(q.trim())));
  return <>
    <Field label="Buscar comuna" type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
    <ul className="mt-3 min-h-[50dvh] divide-y divide-line">{found.map((c) => <li key={c.code}><button type="button" className="flex min-h-12 w-full items-center justify-between text-left font-medium" onClick={() => onChoose(c)}><span>{c.name}</span><span className="text-soft tabular-nums">{clp(c.delivery_fee_clp)}</span></button></li>)}
      {found.length === 0 && <li className="py-4 text-soft">No despachamos a “{q.trim()}”. Revisa cómo está escrita: llegamos solo a la Región Metropolitana.</li>}
    </ul>
  </>;
}
