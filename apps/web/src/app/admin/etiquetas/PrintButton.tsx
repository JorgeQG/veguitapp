'use client';
import { useState } from 'react';
import { Notice } from '@/components/ui';
import { markLabelsPrinted } from '@/server/actions';
export function PrintButton({ day, stale }: { day: string; stale: number }) {
  const [error, setError] = useState('');
  return <div className="grid max-w-md gap-3">{stale > 0 && <Notice bad>Cambió el camión o la parada de {stale} etiquetas ya impresas. Vuelve a imprimirlas.</Notice>}{error && <Notice bad>{error}</Notice>}
    <button type="button" className="btn-main" onClick={async () => { window.print(); const r = await markLabelsPrinted(day); setError(r.ok ? '' : r.error); }}>Imprimir etiquetas</button></div>;
}
