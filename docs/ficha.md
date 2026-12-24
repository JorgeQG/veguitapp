# Ficha de Veguitapp: feria a domicilio

Estado: **en construcción** desde el 2026-12-24 (aprobaste partir por la interfaz y la base a la vez). Los [S] siguen por revisar.
**[D]** = lo decidiste tú. **[S]** = supuesto mío, por revisar.

## El negocio
- [D] Tienda única: compras en La Vega y revendes con tu precio. Sin comisiones ni pagos a terceros.
- [D] El cliente pide hoy y recibe al día siguiente. Se compra y se arma de madrugada; los camiones salen en la mañana.
- [D] Pago completo en línea al pedir.
- [D] Se parte con 10 a 15 comunas cercanas entre sí, que el admin activa o desactiva.
- [D] Tarifa de despacho por comuna, compra mínima y despacho gratis sobre cierto total.
- [S] La Vega Central de Santiago; pesos chilenos; zona horaria `America/Santiago`; Mercado Pago.
- [S] Clientes: solo personas, sin factura de empresa al inicio.

## Perfiles
| Perfil | En el código | Qué hace |
|---|---|---|
| Cliente | `client` | Elige productos, paga, sigue el camión en el mapa |
| Armador | `packer` | Arma las cajas, marca faltantes, escanea el QR al terminar |
| Despachador | `driver` | Ve su ruta, comparte su ubicación, escanea el QR al entregar |
| Admin | `admin` | Catálogo, precios, comunas, pedidos, etiquetas, camiones, rutas, mapa, devoluciones |

Pediste tres perfiles; el armador es el cuarto, porque usa la app y no debe ver ventas ni datos de más.

## Un día de operación
Las horas son supuestos y se cambian desde el admin.

| Hora | Qué pasa |
|---|---|
| Hasta las 20:00 | El cliente hace su pedido para mañana. Después de esa hora, queda para el día subsiguiente |
| 20:15 | Vence el plazo para terminar un pago iniciado antes del cierre. Se cierra el día |
| 20:15 | Se calculan las rutas y se generan la **lista de compra** total y las **etiquetas** |
| Madrugada | Se compra; el armador arma cada caja y escanea su QR. La app le muestra el despachador y el número de parada |
| Mañana | Cada despachador inicia su ruta. El cliente ve el camión en el mapa |
| En la puerta | El despachador escanea el QR y el pedido queda despachado |

## Estados del pedido
```
pending_payment ─pagar─> paid ─cierre─> to_pack ─QR armador─> packed ─inicia ruta─> on_route ─QR despachador─> delivered
      │                    │                                                            │
      └─vence─> expired    └─antes del cierre─> cancelled (devolución 100%)             └─nadie recibe─> delivery_failed
```

## Etiqueta y QR
- [S] Un pedido puede ocupar varias cajas: cada una lleva su etiqueta ("caja 1 de 2") y su QR. El pedido queda armado o despachado cuando están escaneadas todas.
- [S] La etiqueta muestra número de pedido, nombre, dirección, comuna, indicaciones, camión y parada. Si cambia la ruta, el admin ve cuáles hay que reimprimir.
- [S] El QR lleva solo un código aleatorio, sin datos personales. Quien lo lea con otra app no ve nada.
- [S] Al escanear se guardan la foto, la hora, quién fue y la ubicación. Solo sirve el QR de una caja de esa ruta, y escanear dos veces no duplica nada.
- [S] Sin señal, el escaneo queda guardado en el teléfono y se envía al recuperar conexión.

## Rutas
- [D] Se calculan al cierre con todos los pedidos del día, no caja por caja. El escaneo del armador revela la asignación ya calculada.
- [S] Consideran la cantidad de camiones disponibles, las cajas que caben en cada uno y el tiempo de viaje. Salida desde La Vega.
- [S] El admin puede mover una parada a mano, por ejemplo si falla un camión.
- [S] Cupo diario de pedidos según la capacidad de los camiones: al llenarse, la app ofrece el día siguiente.
- La dirección se guarda con su punto exacto en el mapa, confirmado por el cliente. La receta base solo usaba la comuna; aquí no alcanza.

## Mapa en vivo
- [D] Al inicio el despachador usa solo la web.
- **Límite conocido:** con la pantalla bloqueada o con Waze abierto, el teléfono deja de enviar la ubicación. La app mantendrá la pantalla encendida, y cliente y admin verán "actualizado hace X min" en vez de una posición falsa. Si molesta en la práctica, se empaqueta como app Android.
- [S] El cliente ve el camión solo mientras su pedido está en ruta, con cuántas entregas faltan antes de la suya. Nunca ve direcciones ajenas.
- [S] El admin ve a todos los despachadores, con recorrido hecho y paradas pendientes. El recorrido se borra a los 30 días.

## Dinero
- [D] Precio fijo: la diferencia de peso la absorbes tú.
- [D] Si falta un producto: reemplazo si el cliente lo autorizó al comprar; si no, devolución de ese monto.
- [S] Un reemplazo más caro no se cobra; si es más barato, se devuelve la diferencia.
- [S] Cancelación gratis hasta el cierre. Después no se puede, porque ya se está comprando.
- Los precios los calcula el servidor y quedan congelados en el pedido.

## Qué cambia respecto de la receta de servicios
Se mantienen: stack (Next.js, Supabase, PWA), pago que confirma, dinero congelado, seguridad en la base, reglas móviles, avisos y dos ambientes.
Se quitan: proveedores, comisión, calendario, posicionamiento y pagos a proveedores.
Se agregan: catálogo y carro, cierre diario, lista de compra, cajas con QR, rutas, ubicación en vivo.

## Pendiente de tu decisión
Ninguno impide empezar la Fase 0. Al lado, la fase que lo necesita.
1. Nombre: **Veguitapp**, decidido el 2026-12-24. Falta el dominio y revisar en INAPI que la marca esté libre.
2. Lista de comunas (Fase 1). Propuesta: Recoleta, Independencia, Santiago, Providencia, Ñuñoa, Conchalí, Quinta Normal, Estación Central, San Miguel, San Joaquín, Macul, Huechuraba, Renca, Las Condes, Vitacura.
3. Hora de cierre, días de despacho y feriados (Fase 1).
4. Tarifas por comuna, compra mínima y monto de despacho gratis (Fase 1).
5. Cantidad de camiones y cajas que caben en cada uno (Fase 5).
6. Qué pasa si nadie recibe: conserje, vecino, reintento o devolución (Fase 6).
7. **Con un contador, antes del primer cobro real:** IVA, boleta electrónica y su nota de crédito en las devoluciones.
