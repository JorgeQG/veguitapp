import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Role } from '@/lib/types';
import { callAs } from './db';

export const COOKIE = 'vg_local_user';
/** Ingreso de prueba: sin contraseña, solo en el equipo local. Se reemplaza por Supabase Auth. */
export const localLoginEnabled = () => process.env.NODE_ENV !== 'production' || process.env.VEGUITAPP_LOCAL === '1';

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
export const TEST_USERS: { id: string; role: Role; name: string; home: string; does: string }[] = [
  { id: id(1), role: 'client', name: 'Cliente', home: '/', does: 'Compra y sigue su pedido' },
  { id: id(2), role: 'client', name: 'Segundo cliente', home: '/', does: 'Para probar con dos pedidos' },
  { id: id(6), role: 'admin', name: 'Admin', home: '/admin', does: 'Cierra el día, etiquetas, mapa' },
  { id: id(3), role: 'packer', name: 'Armador', home: '/armado', does: 'Arma cajas y escanea' },
  { id: id(4), role: 'driver', name: 'Despachador 1', home: '/ruta', does: 'Camión 1' },
  { id: id(5), role: 'driver', name: 'Despachador 2', home: '/ruta', does: 'Camión 2' },
];

export async function currentUser() {
  // Leer la cookie primero deja la página dinámica: ninguna pantalla con datos se genera al compilar.
  const v = (await cookies()).get(COOKIE)?.value;
  if (!localLoginEnabled()) return null;
  return TEST_USERS.find((u) => u.id === v) ?? null;
}

/** La base vuelve a revisar el rol en cada función; esto solo decide qué pantalla se muestra. */
export async function requireRole(role: Role, path: string) {
  const u = await currentUser();
  if (!u) redirect(`/ingresar?next=${encodeURIComponent(path)}`);
  if (u.role !== role) redirect(u.home);
  return u;
}

export async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const u = await currentUser();
  return callAs<T>(u ? { userId: u.id } : 'anon', fn, args);
}
