// Aplica a la base en la nube las migraciones que falten.
// Uso: node --env-file=<archivo con DATABASE_URL> scripts/migrate-cloud.mjs
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';

const pg = createRequire(new URL('../packages/db/package.json', import.meta.url))('pg');
const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) throw new Error('Falta DATABASE_URL');
const c = new pg.Client({ connectionString: url.replace('sslmode=require', 'sslmode=verify-full') });
const read = (f) => readFileSync(new URL(`../supabase/${f}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

await c.connect();
try {
  await c.query('begin');
  await c.query('create schema if not exists veguitapp_meta');
  await c.query('create table if not exists veguitapp_meta.applied (name text primary key, hash text not null, at timestamptz not null default now())');
  await c.query('lock table veguitapp_meta.applied');
  const done = new Map((await c.query('select name, hash from veguitapp_meta.applied')).rows.map((r) => [r.name, r.hash]));
  const migrations = readdirSync(new URL('../supabase/migrations', import.meta.url)).filter((f) => f.endsWith('.sql')).sort().map((f) => `migrations/${f}`);
  for (const f of ['local/auth_shim.sql', ...migrations, 'seed.sql']) {
    let sql = read(f);
    const hash = createHash('sha256').update(sql).digest('hex');
    if (done.has(f)) {
      if (done.get(f) !== hash && f !== 'seed.sql') throw new Error(`${f} cambió después de aplicarse: crea otra migración`);
      continue;
    }
    if (f === 'local/auth_shim.sql') sql = `${sql.replace('nologin bypassrls', 'nologin')}\ngrant anon, authenticated, service_role to current_user;`;
    try { await c.query(sql); } catch (e) { throw new Error(`${f}: ${e.message}`); }
    await c.query('insert into veguitapp_meta.applied (name, hash) values ($1, $2)', [f, hash]);
    console.log('aplicada', f);
  }
  await c.query('commit');
  console.log('base al día');
} catch (e) {
  await c.query('rollback');
  console.error(e.message);
  process.exitCode = 1;
} finally {
  await c.end();
}
