// Borra solo la base local de prueba y sus fotos (~/.veguitapp). Detén la app antes de usarlo.
import { readdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const dir = join(homedir(), '.veguitapp');
let names = [];
try { names = readdirSync(dir); } catch {}
for (const n of names.filter((x) => /^pg-[0-9a-f]{12}$/.test(x) || x === 'photos')) rmSync(join(dir, n), { recursive: true });
console.log('Base local borrada. Se crea de nuevo al abrir la app.');
