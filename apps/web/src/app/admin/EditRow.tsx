'use client';
import { useState, useTransition } from 'react';
import { ProductPhoto } from '@/components/ProductPhoto';
import type { Result } from '@/lib/types';

/** Fila con un número y un interruptor. "Guardar" aparece solo si algo cambió. */
export function EditRow({ slug, name, detail, prefix, label, value, on, onText, action }: {
  slug?: string; name: string; detail?: string; prefix?: string; label: string; value: number; on: boolean; onText: string; action: (value: number, on: boolean) => Promise<Result<unknown>>;
}) {
  const [v, setV] = useState(String(value));
  const [a, setA] = useState(on);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const dirty = v !== String(value) || a !== on;
  return <li className="py-3"><form className="flex flex-wrap items-center gap-3" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await action(Number(v || 0), a); setError(r.ok ? '' : r.error); }); }}>
    {slug && <ProductPhoto slug={slug} className="size-11 shrink-0" />}
    <span className="min-w-36 flex-1"><strong className="block leading-tight">{name}</strong>{detail && <span className="text-sm text-soft">{detail}</span>}</span>
    <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-leaf" checked={a} onChange={(e) => setA(e.target.checked)} />{onText}</label>
    <span className="flex items-center gap-1">{prefix}<input aria-label={`${label} de ${name}`} inputMode="numeric" value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, '').slice(0, 7))} className="min-h-11 w-24 rounded-lg border border-[#7d8b7a] px-3 text-right tabular-nums" /></span>
    <button className={`btn-main min-h-11 px-4 ${dirty ? '' : 'invisible'}`} disabled={!dirty || pending}>Guardar</button>
  </form>{error && <p role="alert" className="mt-1 text-sm text-bad">{error}</p>}</li>;
}
