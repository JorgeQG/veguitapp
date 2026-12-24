import pg from 'pg';
import type { Caller } from './index';

export function openCloudDb(url: string): pg.Pool {
  // verify-full: exige que el certificado sea del servidor, también en versiones futuras de pg.
  return new pg.Pool({ connectionString: url.replace('sslmode=require', 'sslmode=verify-full'), max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 15_000 });
}

/** Igual que rpc() local: identidad y rol valen solo dentro de la transacción. */
export async function rpcCloud<T>(pool: pg.Pool, caller: Caller, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const names = Object.keys(args);
  if (![fn, ...names].every((n) => /^[a-z_]+$/.test(n))) throw new Error('Nombre inválido');
  const role = caller === 'anon' ? 'anon' : caller === 'service' ? 'service_role' : 'authenticated';
  const claims = JSON.stringify(typeof caller === 'object' ? { sub: caller.userId, role } : { role });
  const c = await pool.connect();
  let broken: Error | undefined;
  try {
    await c.query('begin');
    await c.query(`select set_config('request.jwt.claims', $1, true), set_config('role', $2, true)`, [claims, role]);
    // pg convierte los arreglos a arreglos de Postgres; aquí siempre son jsonb.
    const values = Object.values(args).map((v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : v));
    const res = await c.query<{ r: T }>(`select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`, values);
    await c.query('commit');
    return res.rows[0]!.r;
  } catch (e) {
    await c.query('rollback').catch((x: Error) => { broken = x; });
    throw e;
  } finally {
    c.release(broken);
  }
}
