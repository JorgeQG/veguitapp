'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { clp, estimateCart } from '@veguitapp/shared';
import { ProductPhoto } from '@/components/ProductPhoto';
import { Stepper } from '@/components/ui';
import { setQty, useCart } from '@/lib/cart';
import type { Shop } from '@/lib/types';

const CATS = [['', 'Todo'], ['verduras', 'Verduras'], ['frutas', 'Frutas'], ['hierbas', 'Hierbas'], ['despensa', 'Despensa']] as const;
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function Catalog({ shop }: { shop: Shop }) {
  const cart = useCart();
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const list = useMemo(() => shop.products.filter((p) => (!cat || p.category === cat) && plain(p.name).includes(plain(q.trim()))), [shop.products, cat, q]);
  const { subtotal, missingForMin } = estimateCart(shop.products.filter((p) => p.available && cart[p.id]).map((p) => ({ price_clp: p.price_clp, qty: cart[p.id]! })), shop, null);

  return (
    <>
      <div className="sticky top-0 z-10 border-b border-line bg-white">
        <div className="px-4 pt-2">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca tomate, palta, cilantro" aria-label="Buscar productos"
            className="min-h-12 w-full rounded-xl bg-mist px-4 text-base placeholder:text-soft" />
        </div>
        <div className="no-bar flex overflow-x-auto px-2" role="group" aria-label="Categorías">
          {CATS.map(([id, label]) => <button key={id} type="button" aria-pressed={cat === id} onClick={() => setCat(id)}
            className="min-h-12 whitespace-nowrap border-b-4 border-transparent px-3 font-medium text-soft aria-pressed:border-leaf aria-pressed:font-bold aria-pressed:text-ink">{label}</button>)}
        </div>
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-6 px-4 py-5 sm:grid-cols-3">
        {list.map((p, i) => (
          <li key={p.id} className="flex flex-col">
            <div className="relative overflow-hidden rounded-xl bg-mist">
              <ProductPhoto slug={p.slug} lazy={i >= 4} className={`mx-auto aspect-square h-auto w-full p-2 ${p.available ? '' : 'opacity-40 grayscale'}`} />
              <span className="sign absolute bottom-2 left-2 text-xl">{clp(p.price_clp)}</span>
            </div>
            <h2 className="mt-2 font-semibold leading-tight">{p.name}</h2>
            <p className="mb-2 text-sm text-soft">{p.unit_label}</p>
            <div className="mt-auto">
              {!p.available ? <p className="flex min-h-11 items-center font-semibold text-soft">Hoy no hay</p>
                : cart[p.id] ? <Stepper qty={cart[p.id]!} label={p.name} onChange={(n) => setQty(p.id, n)} />
                : <button type="button" onClick={() => setQty(p.id, 1)} aria-label={`Agregar ${p.name}`} className="min-h-11 w-full rounded-xl border-2 border-leaf font-semibold text-leaf hover:bg-mist">Agregar</button>}
            </div>
          </li>
        ))}
      </ul>
      {list.length === 0 && <div className="px-4 py-8"><p className="mb-4">No tenemos “{q}”{cat ? ' en esta categoría' : ''}.</p><button type="button" className="btn-plain" onClick={() => { setQ(''); setCat(''); }}>Ver todos los productos</button></div>}
      {subtotal > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-10 mx-auto max-w-3xl px-4 pb-2">
          <Link href="/pedido" className="btn-main w-full justify-between py-2"><span className="text-left leading-tight">Ver carro{missingForMin > 0 && <span className="block text-sm font-normal">Te faltan {clp(missingForMin)} para el mínimo</span>}</span><span className="text-lg tabular-nums">{clp(subtotal)}</span></Link>
        </div>
      )}
    </>
  );
}
