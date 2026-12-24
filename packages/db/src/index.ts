import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite, type PGliteInterface } from '@electric-sql/pglite';

export type Caller = { userId: string } | 'anon' | 'service';

function readSql(supabaseDir: string): string[] {
  const dir = join(supabaseDir, 'migrations');
  return [
    join(supabaseDir, 'local', 'auth_shim.sql'),
    ...readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => join(dir, f)),
    join(supabaseDir, 'seed.sql'),
  ].map((f) => readFileSync(f, 'utf8'));
}

/** Para pruebas: borra todo y vuelve a aplicar migraciones y seed en el mismo motor. */
export async function rebuildLocalDb(db: PGlite, supabaseDir: string): Promise<void> {
  await db.exec(`drop schema public cascade; drop schema auth cascade; create schema public;
    drop owned by anon, authenticated, service_role; drop role anon, authenticated, service_role;`);
  for (const s of readSql(supabaseDir)) await db.exec(s);
}

/**
 * Postgres local con las mismas migraciones que irán a Supabase.
 * Mientras nada esté publicado, un cambio en el SQL crea una base local nueva.
 */
export async function openLocalDb(supabaseDir: string, dataRoot?: string): Promise<PGlite> {
  const sql = readSql(supabaseDir);
  let dataDir: string | undefined;
  if (dataRoot) {
    mkdirSync(dataRoot, { recursive: true });
    dataDir = join(dataRoot, `pg-${createHash('sha256').update(sql.join('\0')).digest('hex').slice(0, 12)}`);
  }
  const db = await PGlite.create(dataDir);
  const ready = await db.query<{ ok: boolean }>(`select to_regnamespace('auth') is not null as ok`);
  if (!ready.rows[0]?.ok) {
    await db.transaction(async (tx) => {
      for (const s of sql) await tx.exec(s);
    });
  }
  return db;
}

/** Llama una función SQL con la identidad y los permisos reales de quien la pide. */
export async function rpc<T>(db: PGliteInterface, caller: Caller, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const names = Object.keys(args);
  if (![fn, ...names].every((n) => /^[a-z_]+$/.test(n))) throw new Error('Nombre inválido');
  return db.transaction(async (tx) => {
    const role = caller === 'anon' ? 'anon' : caller === 'service' ? 'service_role' : 'authenticated';
    const claims = typeof caller === 'object' ? { sub: caller.userId, role } : { role };
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
    await tx.exec(`set local role ${role}`);
    const res = await tx.query<{ r: T }>(
      `select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`,
      Object.values(args),
    );
    return res.rows[0]!.r;
  });
}
