'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import type { Result } from '@/lib/types';

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    document.documentElement.style.overflow = open ? 'hidden' : '';
    return () => { document.documentElement.style.overflow = ''; };
  }, [open]);
  // El evento close llega tarde: si la hoja ya se volvió a abrir, ese aviso es del cierre anterior.
  return (
    <dialog ref={ref} aria-label={title} onClose={() => { if (!ref.current?.open) onClose(); }} onClick={(e) => e.target === ref.current && onClose()}
      className="sheet m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-2xl bg-white p-5 pb-8 text-ink shadow-2xl backdrop:bg-black/50 sm:m-auto sm:max-w-md sm:rounded-2xl">
      {open && <>
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="text-xl font-bold">{title}</h2>
          <button type="button" onClick={onClose} className="btn-plain">Cerrar</button>
        </div>
        {children}
      </>}
    </dialog>
  );
}

export function Field({ label, prefix, error, className, ...props }: { label: string; prefix?: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">{label}</label>
      <div className="flex items-center rounded-xl border border-[#7d8b7a] bg-white focus-within:border-leaf focus-within:ring-2 focus-within:ring-leaf">
        {prefix && <span className="whitespace-nowrap pl-4 text-soft">{prefix}</span>}
        <input id={id} aria-invalid={!!error} {...props} className="min-h-12 w-full min-w-0 rounded-xl bg-transparent px-4 text-base outline-none" />
      </div>
      {error && <p className="mt-1 text-sm text-bad">{error}</p>}
    </div>
  );
}

export function Notice({ children, bad }: { children: React.ReactNode; bad?: boolean }) {
  return <p role={bad ? 'alert' : 'status'} className={`rounded-xl px-4 py-3 ${bad ? 'bg-[#fbe9e7] text-bad' : 'bg-mist'}`}>{children}</p>;
}

/** Botón que ejecuta una acción del servidor y muestra su error debajo. */
export function ActionButton({ action, children, className = 'btn-main', confirm, busy = 'Un momento', onDone }: {
  action: () => Promise<Result<unknown>>; children: React.ReactNode; className?: string; confirm?: string; busy?: string; onDone?: () => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  const [asking, setAsking] = useState(false);
  const go = () => { setAsking(false); start(async () => { const r = await action(); setError(r.ok ? '' : r.error); if (r.ok) onDone?.(); }); };
  return (
    <div className="grid gap-2">
      <button type="button" disabled={pending} className={className} onClick={() => (confirm ? setAsking(true) : go())}>{pending ? busy : children}</button>
      {error && <Notice bad>{error}</Notice>}
      {confirm && <Sheet open={asking} onClose={() => setAsking(false)} title="Confirma">
        <p className="mb-5">{confirm}</p>
        <button type="button" className={`${className} w-full`} onClick={go}>{children}</button>
      </Sheet>}
    </div>
  );
}

export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && router.refresh(), seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}

export function Stepper({ qty, onChange, max = 50, label }: { qty: number; onChange: (n: number) => void; max?: number; label: string }) {
  const b = 'grid size-11 place-items-center text-2xl font-semibold leading-none disabled:opacity-40';
  return (
    <div className="inline-flex items-center rounded-xl bg-leaf text-white" role="group" aria-label={`Cantidad de ${label}`}>
      <button type="button" className={b} onClick={() => onChange(qty - 1)} disabled={qty <= 0} aria-label={`Quitar uno de ${label}`}>−</button>
      <span className="min-w-7 text-center font-bold tabular-nums" aria-live="polite">{qty}</span>
      <button type="button" className={b} onClick={() => onChange(qty + 1)} disabled={qty >= max} aria-label={`Agregar uno de ${label}`}>+</button>
    </div>
  );
}
