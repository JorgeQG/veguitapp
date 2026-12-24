# Pendientes

## Decisiones del negocio
Ver el final de `ficha.md`: comunas, hora de cierre, tarifas, camiones, qué pasa si nadie recibe, y lo tributario con un contador.
Precios, pesos, tarifas y cupos de `supabase/seed.sql` son de ejemplo.
- Despacho a comunas lejanas (Melipilla, Alhué, San Pedro): qué días, con qué camión y si aplica el despacho gratis sobre $45.000.

## Construcción
- Revisar que el punto del mapa caiga dentro de la comuna elegida: hoy se puede pagar la tarifa de una y marcar otra.
- Las rutas calculan todo a 22 km/h y no tienen tope de horas: con comunas lejanas, la hora estimada sale mal.
- Probar en teléfono real con https: cámara en vivo, GPS y pantalla encendida.
- Imprimir una etiqueta real de 10 × 10 cm y escanearla.
- Antes de cargar datos de clientes reales: ingreso real y quitar `VEGUITAPP_LOCAL` del sitio.
- Ingreso con Google o correo, e invitación de armadores y despachadores.
- Guardar escaneos sin señal y enviarlos después.
- Mover paradas a mano entre camiones.
- Borrar recorridos a los 30 días.
- Pagos reales y devoluciones (hoy el pago es simulado y la devolución solo se registra).
- Avisos por correo y notificación.
- Definir qué pasa si falta el pedido completo.
- Elegir proveedor de mapas para producción.
- Revisar en INAPI la marca Veguitapp y reservar el dominio.
