export const BOX_MAX_GRAMS = 15_000;
export const CHECKOUT_HOLD_MINUTES = 30;

export const boxesForGrams = (grams: number) => Math.max(1, Math.ceil(grams / BOX_MAX_GRAMS));

export const clp = (amount: number) => `$${Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;

/** Lo que muestra el carro. El monto que vale lo recalcula place_order() en la base. */
export function estimateCart(
  lines: { price_clp: number; qty: number }[],
  rules: { min_order_clp: number; free_delivery_from_clp: number | null },
  communeFee: number | null,
) {
  const subtotal = lines.reduce((sum, l) => sum + l.price_clp * l.qty, 0);
  const free = rules.free_delivery_from_clp !== null && subtotal >= rules.free_delivery_from_clp;
  const delivery = free ? 0 : communeFee;
  return { subtotal, delivery, total: subtotal + (delivery ?? 0), missingForMin: Math.max(0, rules.min_order_clp - subtotal) };
}
