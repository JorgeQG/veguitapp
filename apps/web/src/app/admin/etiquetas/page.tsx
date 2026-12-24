import type { Metadata } from 'next';
import QRCode from 'qrcode';
import { Logo } from '@/components/Logo';
import { Notice } from '@/components/ui';
import { fmtDay, plural } from '@/lib/format';
import { loadDay } from '@/server/admin-day';
import { DayPicker, NoOrders } from '../DayPicker';
import { PrintButton } from './PrintButton';
export const metadata: Metadata = { title: 'Etiquetas' };
export default async function Page({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  const { days, data } = await loadDay(searchParams);
  if (!data) return <NoOrders />;
  const sorted = data.orders.filter((o) => o.position).sort((a, b) => a.vehicle_name!.localeCompare(b.vehicle_name!) || a.position! - b.position!);
  const labels = await Promise.all(sorted.flatMap((o) => o.boxes.map(async (b) => ({ o, b, qr: await QRCode.toString(`vgt:${b.token}`, { type: 'svg', margin: 0, errorCorrectionLevel: 'Q' }) }))));
  return <><DayPicker days={days} current={data.day} path="/admin/etiquetas" /><div className="no-print"><h1 className="text-2xl font-bold">Etiquetas del {fmtDay(data.day)}</h1>
    {labels.length ? <><p className="mb-4 mt-1">{plural(labels.length, 'etiqueta', 'etiquetas')} de 10 × 10 cm, una por caja, en orden de reparto.</p><PrintButton day={data.day} stale={labels.filter((l) => l.b.label_stale).length} /></>
      : <div className="mt-4"><Notice>Las etiquetas salen al cerrar los pedidos y calcular las rutas, para que lleven camión y parada.</Notice></div>}</div>
    <div className="mt-6 flex flex-wrap gap-4 print:m-0 print:block">{labels.map(({ o, b, qr }) => (
      <article key={b.id} className="label flex h-[100mm] w-[100mm] max-w-full flex-col justify-between overflow-hidden border border-ink bg-white p-[5mm] text-black">
        <header className="flex items-start justify-between gap-2"><div><p className="text-[22pt] font-extrabold leading-none">{o.vehicle_name}</p><p className="mt-1 text-[15pt] font-bold leading-none">Parada {o.position}</p></div><p className="text-right text-[11pt] leading-tight">Pedido <strong>{o.number}</strong><br />Caja {b.index} de {o.box_count}</p></header>
        <div className="flex items-center gap-[4mm]"><div className="size-[38mm] shrink-0 [&>svg]:size-full" role="img" aria-label={`QR de la caja ${b.short_code}`} dangerouslySetInnerHTML={{ __html: qr }} /><div className="min-w-0"><p className="line-clamp-3 text-[14pt] font-bold leading-tight">{o.address_line}</p>{o.address_extra && <p className="line-clamp-2 text-[12pt]">{o.address_extra}</p>}<p className="text-[12pt] font-semibold">{o.commune_name}</p></div></div>
        <footer className="text-[10pt] leading-snug"><Logo tone="una-tinta" className="mb-[2mm] h-[8mm]" /><p><strong>{o.contact_name}</strong> · {o.contact_phone}</p>{o.delivery_notes && <p className="line-clamp-2">{o.delivery_notes}</p>}<p className="mt-1 flex justify-between"><span>{fmtDay(data.day)}</span><strong className="tracking-widest">{b.short_code}</strong></p></footer>
      </article>))}</div></>;
}
