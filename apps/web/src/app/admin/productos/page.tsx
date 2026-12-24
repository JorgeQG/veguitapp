import type { Metadata } from 'next';
import type { Shop } from '@/lib/types';
import { call } from '@/server/session';
import { updateProduct } from '@/server/actions';
import { EditRow } from '../EditRow';
export const metadata: Metadata = { title: 'Productos' };
export default async function Page() {
  const { products } = await call<Shop>('get_shop');
  return <><h1 className="text-2xl font-bold">Productos</h1><p className="mb-5 mt-1">Un precio nuevo vale para los pedidos que entren desde ahora. Los ya hechos no cambian.</p>
    <ul className="max-w-3xl divide-y divide-line">{products.map((p) => <EditRow key={p.id} slug={p.slug} name={p.name} detail={p.unit_label} prefix="$" label="Precio" value={p.price_clp} on={p.available} onText="Hay" action={updateProduct.bind(null, p.id)} />)}</ul></>;
}
