import { StaffHeader } from '@/components/Chrome';
import { requireRole } from '@/server/session';
const TABS = [['/admin', 'Pedidos'], ['/admin/compra', 'Compra'], ['/admin/etiquetas', 'Etiquetas'], ['/admin/mapa', 'Mapa'], ['/admin/productos', 'Productos'], ['/admin/ajustes', 'Ajustes']] as const;
export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireRole('admin', '/admin');
  return <><StaffHeader name={user.name} tabs={TABS} /><main className="mx-auto max-w-6xl px-4 pb-16 pt-5 print:max-w-none print:p-0">{children}</main></>;
}
