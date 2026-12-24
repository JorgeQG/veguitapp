import type { Metadata } from 'next';
import { StaffHeader } from '@/components/Chrome';
import { AutoRefresh } from '@/components/ui';
import type { DriverRoute } from '@/lib/types';
import { call, requireRole } from '@/server/session';
import { Route } from './Route';
export const metadata: Metadata = { title: 'Mi ruta' };
export default async function Page() {
  const user = await requireRole('driver', '/ruta');
  const route = await call<DriverRoute | null>('my_route');
  return <><StaffHeader name={user.name} /><main className="mx-auto max-w-3xl pb-32"><AutoRefresh seconds={20} />
    {route ? <Route route={route} /> : <div className="px-4 pt-5"><h1 className="mb-2 text-2xl font-bold">No tienes ruta asignada</h1><p>Aparece aquí cuando el admin cierra los pedidos y calcula las rutas.</p></div>}</main></>;
}
