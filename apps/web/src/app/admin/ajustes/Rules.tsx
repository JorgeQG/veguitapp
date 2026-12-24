'use client';
import { useState } from 'react';
import { ActionButton, Field, Notice } from '@/components/ui';
import { updateSettings } from '@/server/actions';
export function Rules({ cutoff, min, free }: { cutoff: string; min: number; free: number | null }) {
  const [f, setF] = useState({ cutoff, min: String(min), free: free === null ? '' : String(free) });
  const [saved, setSaved] = useState(false);
  const set = (k: keyof typeof f, clean = (s: string) => s.replace(/\D/g, '').slice(0, 7)) => (e: React.ChangeEvent<HTMLInputElement>) => { setSaved(false); setF({ ...f, [k]: clean(e.target.value) }); };
  return <div className="grid max-w-md gap-4"><Field label="Hora de cierre (24 h, por ejemplo 20:00)" value={f.cutoff} maxLength={5} onChange={set('cutoff', (s) => s)} /><Field label="Compra mínima" prefix="$" inputMode="numeric" value={f.min} onChange={set('min')} /><Field label="Despacho gratis desde (vacío: nunca)" prefix="$" inputMode="numeric" value={f.free} onChange={set('free')} />
    <ActionButton action={() => updateSettings(f.cutoff, Number(f.min), f.free ? Number(f.free) : null)} onDone={() => setSaved(true)}>Guardar</ActionButton>{saved && <Notice>Guardado.</Notice>}</div>;
}
