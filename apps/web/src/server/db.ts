import 'server-only';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Caller } from '@veguitapp/db';
import { openCloudDb, rpcCloud } from '@veguitapp/db/cloud';

type Rpc = <T>(caller: Caller, fn: string, args: Record<string, unknown>) => Promise<T>;
const store = globalThis as unknown as { vgDb?: Promise<Rpc> };

/** Con DATABASE_URL usa la base en la nube; sin ella, la local. */
async function connect(): Promise<Rpc> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const pool = openCloudDb(url);
    // Sin esto, una conexión inactiva que Neon corta bota el proceso.
    pool.on('error', (e) => console.error('Conexión inactiva cortada:', e.message));
    return (caller, fn, args) => rpcCloud(pool, caller, fn, args);
  }
  if (process.env.VERCEL) throw new Error('Falta DATABASE_URL');
  const { openLocalDb, rpc } = await import('@veguitapp/db');
  const db = await openLocalDb(resolve(/* turbopackIgnore: true */ process.cwd(), '../../supabase'), join(homedir(), '.veguitapp'));
  return (caller, fn, args) => rpc(db, caller, fn, args);
}

/** Punto único de acceso a datos. */
export async function callAs<T>(caller: Caller, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  try {
    store.vgDb ??= connect().catch((e) => { store.vgDb = undefined; throw e; });
    return await (await store.vgDb)<T>(caller, fn, args);
  } catch (e) {
    throw new DbError(e);
  }
}

export class DbError extends Error {
  constructor(cause: unknown) {
    const { code, message } = cause as { code?: string; message?: string };
    // Solo los mensajes escritos por nosotros llegan a la persona.
    const ours = code === 'P0001' || code === 'P0002' || (code === '42501' && message?.startsWith('No tienes'));
    super(ours ? message : code?.startsWith('23') ? 'Hay un dato que no es válido. Revísalo e intenta de nuevo' : 'Algo falló de nuestro lado. Intenta de nuevo');
    if (!ours) console.error(cause);
  }
}

/** Se llama al abrir el panel del día; más adelante lo hará una tarea programada. */
export const expireOrders = () => callAs<number>('service', 'expire_orders');
