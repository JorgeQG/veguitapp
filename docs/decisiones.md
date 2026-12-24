# Decisiones

Fecha, decisión y motivo. Sin el motivo, alguien la deshace.

| Fecha | Decisión | Motivo |
|---|---|---|
| 2026-12-24 | La base local es PGlite (Postgres dentro de Node) con las mismas migraciones que irán a Supabase | No hay Docker en este computador. Cambiar cualquier SQL crea una base local nueva y vacía |
| 2026-12-24 | pnpm sin turbo | Una sola app: turbo no aporta todavía |
| 2026-12-24 | Rutas: minimizan tiempo total más 2 veces la ruta más larga; línea recta a 22 km/h y 5 min por parada | Reparte la carga entre camiones sin pagar un servicio de mapas. Cambiar por tiempos reales de calle al elegir proveedor |
| 2026-12-24 | 15 kg por caja | Supuesto para calcular cupo; ajustar con cajas reales |
| 2026-12-24 | Los mapas se actualizan consultando cada pocos segundos | Funciona igual en local y en Supabase; realtime se evalúa con uso real |
| 2026-12-24 | Mapa base de OpenStreetMap solo para desarrollo | Su servidor público no admite uso comercial intenso |
| 2026-12-24 | Fotos de producto generadas con IA, una sola luz y fondo blanco | Las pediste con aspecto de estudio. Reemplazar por fotos propias antes de abrir |
| 2026-12-24 | Logo: cartel de precio clavado en un tomate | Se reconoce a 16 px y sale de la feria misma. Falta revisar en INAPI que no exista algo parecido. La V con hoja se confunde con "vegetariano" |
| 2026-12-24 | Sitio de pruebas en Vercel con base Neon gratuita, no Supabase | Los dos proyectos gratis de Supabase están ocupados por otras apps. Son las mismas migraciones: se puede volver a Supabase |
| 2026-12-24 | El sitio de pruebas queda abierto, sin protección de acceso | Lo pidió el dueño. Cualquiera con el enlace puede entrar como admin: solo datos inventados hasta que haya ingreso real |
| 2026-12-24 | Las fotos del QR se guardan en la base | En Vercel el disco no se conserva. Si crecen mucho, pasar a un almacén de archivos |
| 2026-12-24 | Subir a `main` en GitHub publica el sitio de pruebas | Lo pidió el dueño. Las migraciones siguen a mano, para que ningún cambio de la base se aplique sin revisarlo |
| 2026-12-24 | Se despacha a las 52 comunas de la Región Metropolitana | Lo pidió el dueño. Tarifas de ejemplo según distancia a La Vega, de $2.000 a $12.000. El admin puede apagar cualquiera |
| 2026-12-24 | En el sitio de pruebas quedan apagadas las 18 comunas más lejanas (tarifa de ejemplo de $6.500 o más) | Lo pidió el dueño. Con ellas, dos camiones tardarían unas 16 horas cada uno. Se encienden en Ajustes; una base nueva parte con las 52 activas |
