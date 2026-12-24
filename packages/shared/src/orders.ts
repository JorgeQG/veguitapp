export const ORDER_STATUSES = [
  'pending_payment', 'expired', 'paid', 'to_pack', 'packed', 'on_route', 'delivered', 'delivery_failed', 'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Espejo de order_transition_allowed() en SQL; sql-parity.test.ts las compara. */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_payment: ['paid', 'expired', 'cancelled'],
  expired: [],
  paid: ['to_pack', 'cancelled'],
  to_pack: ['packed'],
  packed: ['on_route'],
  on_route: ['delivered', 'delivery_failed'],
  delivered: [],
  delivery_failed: [],
  cancelled: [],
};

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: 'Falta pagar',
  expired: 'Venció sin pago',
  paid: 'Pagado',
  to_pack: 'En armado',
  packed: 'Armado',
  on_route: 'En camino',
  delivered: 'Despachado',
  delivery_failed: 'No se pudo entregar',
  cancelled: 'Cancelado',
};

export const FAILURE_LABEL: Record<string, string> = {
  nadie_recibe: 'Nadie recibe',
  direccion_erronea: 'Dirección equivocada',
  rechazado: 'El cliente lo rechazó',
};
