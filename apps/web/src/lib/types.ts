import type { OrderStatus } from '@veguitapp/shared';

export type Role = 'client' | 'packer' | 'driver' | 'admin';
export type Product = { id: string; slug: string; name: string; category: string; unit_label: string; price_clp: number; weight_g: number; available: boolean };
export type Commune = { code: string; name: string; delivery_fee_clp: number; lat: number; lng: number };
export type Shop = {
  delivery_date: string | null; cutoff_at: string | null; min_order_clp: number; free_delivery_from_clp: number | null;
  test_mode: boolean; products: Product[]; communes: Commune[];
};
export type Item = {
  id: string; slug: string; product_id: string; product_name: string; unit_label: string; unit_price_clp: number; qty: number;
  picked_qty: number | null; substitute_name: string | null;
};
export type OrderBase = {
  id: string; number: number; status: OrderStatus; delivery_date: string; contact_name: string; contact_phone: string;
  address_line: string; address_extra: string | null; delivery_notes: string | null; commune_name: string; lat: number; lng: number;
  allow_substitutions: boolean; subtotal_clp: number; delivery_fee_clp: number; total_clp: number; box_count: number;
  failure_reason: string | null; items: Item[];
};
export type MyOrder = OrderBase & {
  can_cancel: boolean; payment_deadline: string; refunds: { amount_clp: number; reason: string; status: string }[];
  tracking: null | { driver_name: string; vehicle_name: string; stops_before: number; position: null | { lat: number; lng: number; recorded_at: string } };
};
export type AdminBox = {
  id: string; index: number; token: string; short_code: string; packed_at: string | null; delivered_at: string | null;
  label_printed: boolean; label_stale: boolean; photos: { kind: 'packed' | 'delivered'; path: string }[];
};
export type AdminOrder = OrderBase & { boxes: AdminBox[]; vehicle_id: string | null; vehicle_name: string | null; position: number | null; refund_clp: number | null };
export type AdminRoute = {
  id: string; vehicle_id: string; vehicle_name: string; driver_name: string; capacity_boxes: number; status: 'planned' | 'in_progress' | 'finished';
  distance_m: number; duration_min: number; track: [number, number][]; last_position_at: string | null;
};
export type AdminDay = {
  day: string; closed: boolean; cutoff_at: string; free_boxes: number; depot: { name: string; lat: number; lng: number };
  orders: AdminOrder[]; vehicles: { id: string; name: string; capacity_boxes: number; driver_name: string }[]; routes: AdminRoute[];
};
export type PackerOrder = {
  id: string; number: number; status: 'to_pack' | 'packed'; first_name: string; allow_substitutions: boolean;
  vehicle_name: string | null; driver_name: string | null; position: number | null;
  items: (Omit<Item, 'unit_price_clp'> & { category: string })[]; boxes: { index: number; short_code: string; packed_at: string | null }[];
};
export type DriverStop = {
  order_id: string; number: number; position: number; status: OrderStatus; contact_name: string; contact_phone: string; address_line: string;
  address_extra: string | null; commune_name: string; delivery_notes: string | null; lat: number; lng: number; failure_reason: string | null;
  boxes: { index: number; short_code: string; delivered_at: string | null }[];
};
export type DriverRoute = {
  id: string; status: 'planned' | 'in_progress' | 'finished'; delivery_date: string; vehicle_name: string; distance_m: number; duration_min: number;
  test_mode: boolean; depot: { name: string; lat: number; lng: number }; stops: DriverStop[];
};
export type AdminSettings = {
  cutoff_time: string; min_order_clp: number; free_delivery_from_clp: number | null;
  communes: (Commune & { active: boolean })[];
  vehicles: { id: string; name: string; capacity_boxes: number; active: boolean; driver_name: string | null }[];
};
export type Result<T = null> = { ok: true; data: T } | { ok: false; error: string };
