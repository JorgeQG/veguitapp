import type { Metadata } from 'next';
import { StaffHeader } from '@/components/Chrome';
import { AutoRefresh } from '@/components/ui';
import { fmtDay } from '@/lib/format';
import type { PackerOrder, Shop } from '@/lib/types';
import { call, requireRole } from '@/server/session';
import { Packing } from './Packing';
export const metadata: Metadata = { title: 'Armado' };
export default async function Page() {
  const user = await requireRole('packer', '/armado');
  const [q, shop] = await Promise.all([call<{ day: string | null; orders: PackerOrder[] }>('packer_queue'), call<Shop>('get_shop')]);
  return <><StaffHeader name={user.name} /><main className="mx-auto max-w-3xl px-4 pb-28 pt-5"><AutoRefresh seconds={20} />
    {q.day ? <Packing day={fmtDay(q.day)} orders={q.orders} products={shop.products.filter((p) => p.available)} />
      : <><h1 className="mb-2 text-2xl font-bold">No hay pedidos para armar</h1><p>Aparecen aquí cuando el admin cierra los pedidos del día.</p></>}</main></>;
}
