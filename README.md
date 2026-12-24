# Veguitapp

Verduras y frutas de La Vega con entrega al día siguiente en Santiago de Chile. En construcción: los precios, tarifas y pedidos son de ejemplo y el pago es simulado.

- **Cliente:** elige productos, paga y sigue el camión en el mapa.
- **Armador:** arma las cajas y escanea su QR; la app le dice a qué camión y parada van.
- **Despachador:** sigue su ruta y escanea el QR al entregar.
- **Admin:** pedidos, etiquetas, rutas, precios y mapa de los camiones.

## Correr en local

Requiere Node 24 o superior y pnpm 10. No hace falta instalar una base de datos.

```
pnpm install
pnpm dev
```

Abre http://localhost:3210 y elige un perfil de prueba.

`pnpm test` corre las pruebas, `pnpm typecheck` revisa los tipos y `pnpm build` compila.

## Documentos

[El negocio](docs/ficha.md) · [Avance](docs/fases.md) · [Decisiones](docs/decisiones.md) · [Pendientes](docs/pendientes.md) · [Diseño](DESIGN.md)
