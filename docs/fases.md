# Plan de fases

Estado al 2026-12-24. Pediste avanzar interfaz y base a la vez, así que las fases 0 a 6 tienen una primera versión que corre en local.

| Fase | Estado |
|---|---|
| 0, 1 | Hechas, en local y en el sitio de pruebas (Vercel y Neon) |
| 2 | Perfiles con permisos listos; el ingreso es de prueba, falta Google o correo |
| 3 a 6 | Funcionan en el navegador en vista de teléfono; **falta probarlas en un teléfono real** (cámara, GPS, impresión). Falta ajuste manual de rutas y escaneo sin señal |
| 7, 8, 9 | Sin empezar |

## Qué incluye cada fase

| Fase | Qué se construye | Listo cuando |
|---|---|---|
| **0. Base del proyecto** | Repositorio, web vacía, pruebas automáticas, `CLAUDE.md` y `docs/` | Compila, las pruebas pasan y la web corre en local |
| **1. Datos y seguridad** | Productos, pedidos, cajas, comunas, camiones, rutas; permisos por perfil; reglas de estados y dinero; datos de ejemplo | Las pruebas demuestran que un cliente no puede ver pedidos ajenos, cambiar precios ni marcarse como pagado |
| **2. Cuentas y perfiles** | Ingreso con Google o correo; el admin invita a armadores y despachadores | Cada perfil entra desde el teléfono y solo ve lo suyo |
| **3. Tienda y pedido** | Catálogo, carro, dirección con punto en el mapa, despacho por comuna, mínimo, cierre diario, pago simulado. En el admin: productos, precios y pedidos | Un cliente pide desde el teléfono y el admin ve llegar el pedido sin recargar |
| **4. Etiquetas y armado** | Lista de compra, etiquetas con QR para imprimir, pantalla del armador, faltantes y reemplazos, escaneo | Un pedido de dos cajas se imprime, arma y escanea con un teléfono real |
| **5. Rutas** | Camiones y capacidad, cálculo al cierre, asignación visible al escanear, ajuste manual | Con 40 pedidos de prueba, ninguna ruta supera la capacidad y todas las cajas tienen camión y parada |
| **6. Despacho y mapa** | Ruta del despachador, ubicación en vivo, mapa del cliente y del admin, escaneo de entrega, entrega fallida | Un recorrido real por la calle se ve en ambos mapas y termina en "despachado" |
| **7. Pagos reales y devoluciones** | Mercado Pago, devolución total y parcial, cancelación hasta el cierre | Pago, faltante y cancelación funcionan con credenciales de prueba |
| **8. Avisos** | Correos y notificaciones: pagado, armado, en camino, próxima parada, entregado, devolución | Cada aviso llega por su canal |
| **9. Producción** | Pruebas de punta a punta, instalación en el teléfono, límites de abuso, ambiente real, dominio | Un cobro real chico se devuelve bien, un día piloto completo sale sin problemas y apruebas abrir |

Después, si hace falta: app Android para el GPS en segundo plano, canastas armadas, pedidos semanales, cupones, venta a empresas.

## Por qué este orden
- El pago real va después de la operación: con pago simulado se prueba el día completo sin mover dinero.
- Etiquetas antes que rutas: escanear bien es la base del seguimiento, y la asignación se suma encima.

## Cuentas que harán falta
- Vercel y Neon: ya creadas para el sitio de pruebas. El ambiente de producción se decide en la Fase 9.
- Proveedor de mapas (direcciones, mapa y tiempos de viaje): Fase 3. Se compara costo y cobertura en Santiago antes de elegir.
- Mercado Pago: Fase 7.
- Dominio y correo: Fases 8 y 9.
