# Veguitapp

Tienda única que vende verduras y frutas de La Vega con entrega al día siguiente (Santiago, Chile). Cuatro perfiles: cliente (`client`), armador (`packer`), despachador (`driver`), admin (`admin`).

## Dónde está cada cosa
- `docs/ficha.md` el negocio · `docs/fases.md` el avance · `docs/decisiones.md` por qué · `docs/pendientes.md` lo que falta
- `DESIGN.md` y `brand/guia-de-marca.html` la identidad
- `supabase/migrations` esquema y reglas · `packages/shared` cálculos y rutas · `packages/db` base local · `apps/web` la app (Next.js)

## Comandos
- `pnpm dev` abre http://localhost:3210 · `pnpm test` · `pnpm typecheck` · `pnpm build`
- `pnpm db:reset` borra los datos locales (cierra la app antes)
- `node scripts/build-brand.mjs` regenera logos e íconos; no los edites a mano

## Sitio de pruebas
- Vercel (São Paulo) con base Neon gratuita. No escribas su dirección aquí: el repositorio es público y el sitio permite entrar como admin. Con `DATABASE_URL` la app usa la nube; sin ella, la base local.
- Subir a `main` publica solo. Las otras ramas generan una vista previa sin base de datos: la tienda no carga ahí.
- Si hay SQL nuevo, antes de subir corre `scripts/migrate-cloud.mjs` con las variables de producción en un archivo fuera del repositorio.

## Reglas
1. Interfaz en español de Chile; código en inglés. Móvil primero.
2. Ningún monto viene del cliente: se calcula en la base y queda congelado en el pedido. Enteros con sufijo `_clp`.
3. RLS en todas las tablas. Se escribe solo por funciones `SECURITY DEFINER` que revisan el perfil con `_require_role`.
4. Una migración aplicada a un ambiente real no se edita; se corrige con otra. `scripts/migrate-cloud.mjs` aplica las que faltan y se niega si una ya aplicada cambió.
5. El cliente nunca recibe direcciones de otros, solo cuántas entregas faltan.
6. El QR lleva un código aleatorio, sin datos personales.
7. El ingreso sin contraseña existe solo en desarrollo o con `VEGUITAPP_LOCAL=1`. El sitio de pruebas lo usa abierto por decisión del dueño (2026-12-24): solo datos inventados. Nunca en producción.
8. No crear proyectos en la nube ni publicar sin confirmación del dueño.
9. Cada decisión nueva va a `docs/decisiones.md` con fecha y motivo.
