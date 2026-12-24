'use client';
import { useSyncExternalStore } from 'react';

type Cart = Record<string, number>;
const KEY = 'veguitapp-cart';
const EMPTY: Cart = {};
let cache: Cart | null = null;
const listeners = new Set<() => void>();
function load(): Cart {
  if (cache) return cache;
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    cache = Object.fromEntries(Object.entries(raw as Cart).filter(([, q]) => Number.isInteger(q) && q > 0 && q <= 50));
  } catch { cache = {}; }
  return cache;
}
function save(next: Cart) {
  cache = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* sin almacenamiento, el carro dura esta visita */ }
  listeners.forEach((l) => l());
}
export function setQty(id: string, qty: number) {
  const { [id]: _, ...rest } = load();
  save(qty > 0 ? { ...rest, [id]: Math.min(50, qty) } : rest);
}
export const clearCart = () => save({});
export function useCart() {
  return useSyncExternalStore((l) => {
    const other = (e: StorageEvent) => { if (e.key === KEY) { cache = null; l(); } };
    listeners.add(l); window.addEventListener('storage', other);
    return () => { listeners.delete(l); window.removeEventListener('storage', other); };
  }, load, () => EMPTY);
}
