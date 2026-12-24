export type Point = { lat: number; lng: number };
export type Stop = Point & { id: string; boxes: number };
export type Truck = { id: string; capacity: number };
export type PlannedRoute = { truckId: string; stopIds: string[]; distanceM: number; durationMin: number };
export type TravelMinutes = (a: Point, b: Point) => number;

const SERVICE_MIN = 5;
const CITY_KMH = 22;
const STREET_FACTOR = 1.35;

export function metersBetween(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(h));
}

/** Estimación por línea recta. Se reemplaza por los tiempos de un proveedor de mapas sin tocar el resto. */
export const straightLineMinutes: TravelMinutes = (a, b) => (metersBetween(a, b) * STREET_FACTOR) / 1000 / CITY_KMH * 60;

/**
 * Reparte las paradas entre los camiones y ordena cada ruta, saliendo del depósito.
 * Minimiza el tiempo total más el de la ruta más larga: sin lo segundo, un solo camión
 * haría casi todo y las últimas entregas llegarían muy tarde.
 */
export function planRoutes(
  depot: Point, stops: Stop[], trucks: Truck[], travel: TravelMinutes = straightLineMinutes, budgetMs = 3000,
): { routes: PlannedRoute[]; unassigned: string[] } {
  const deadline = Date.now() + budgetMs;
  const pts: Point[] = [depot, ...stops];
  const t = pts.map((a) => pts.map((b) => (a === b ? 0 : travel(a, b))));
  const boxes = [0, ...stops.map((s) => s.boxes)];
  const routes: number[][] = trucks.map(() => []);
  const load = trucks.map(() => 0);

  const time = (r: number[]) => r.reduce((sum, s, i) => sum + t[i ? r[i - 1]! : 0]![s]! + SERVICE_MIN, 0);
  const times = trucks.map(() => 0);
  const score = (changes: Record<number, number>) => {
    let sum = 0, max = 0;
    for (let i = 0; i < times.length; i++) {
      const v = changes[i] ?? times[i]!;
      sum += v;
      if (v > max) max = v;
    }
    return sum + 2 * max;
  };
  const insertCost = (r: number[], s: number, at: number) => {
    const prev = at ? r[at - 1]! : 0;
    const next = r[at];
    return t[prev]![s]! + SERVICE_MIN + (next === undefined ? 0 : t[s]![next]! - t[prev]![next]!);
  };
  const bestInsert = (s: number) => {
    let best: { k: number; at: number; cost: number } | null = null;
    for (let k = 0; k < routes.length; k++) {
      if (load[k]! + boxes[s]! > trucks[k]!.capacity) continue;
      for (let at = 0; at <= routes[k]!.length; at++) {
        const cost = score({ [k]: times[k]! + insertCost(routes[k]!, s, at) });
        if (!best || cost < best.cost) best = { k, at, cost };
      }
    }
    return best;
  };

  // Primero los pedidos grandes (caben en menos camiones), después los más lejanos.
  const unassigned: string[] = [];
  const order = stops.map((_, i) => i + 1).sort((a, b) => boxes[b]! - boxes[a]! || t[0]![b]! - t[0]![a]!);
  for (const s of order) {
    const b = bestInsert(s);
    if (!b) { unassigned.push(stops[s - 1]!.id); continue; }
    routes[b.k]!.splice(b.at, 0, s);
    load[b.k]! += boxes[s]!;
    times[b.k] = time(routes[b.k]!);
  }

  // Mejora local: mover una parada a otro lugar o camión, e invertir tramos.
  let improved = true;
  while (improved && Date.now() < deadline) {
    improved = false;
    for (const s of order) {
      const k = routes.findIndex((r) => r.includes(s));
      if (k < 0) continue;
      const before = score({});
      const old = routes[k]!;
      routes[k] = old.filter((x) => x !== s);
      load[k]! -= boxes[s]!;
      const oldTime = times[k]!;
      times[k] = time(routes[k]!);
      const b = bestInsert(s);
      if (b && b.cost < before - 1e-6) {
        routes[b.k]!.splice(b.at, 0, s);
        load[b.k]! += boxes[s]!;
        times[b.k] = time(routes[b.k]!);
        improved = true;
      } else {
        routes[k] = old;
        load[k]! += boxes[s]!;
        times[k] = oldTime;
      }
    }
    for (let k = 0; k < routes.length; k++) {
      for (let i = 0; i < routes[k]!.length - 1 && Date.now() < deadline; i++) {
        for (let j = i + 1; j < routes[k]!.length; j++) {
          const r = routes[k]!;
          const flipped = [...r.slice(0, i), ...r.slice(i, j + 1).reverse(), ...r.slice(j + 1)];
          const v = time(flipped);
          if (v < times[k]! - 1e-6) { routes[k] = flipped; times[k] = v; improved = true; }
        }
      }
    }
  }

  return {
    unassigned,
    routes: routes.flatMap((r, k) => r.length === 0 ? [] : [{
      truckId: trucks[k]!.id,
      stopIds: r.map((s) => stops[s - 1]!.id),
      distanceM: Math.round(r.reduce((sum, s, i) => sum + metersBetween(pts[i ? r[i - 1]! : 0]!, pts[s]!) * STREET_FACTOR, 0)),
      durationMin: Math.round(times[k]!),
    }]),
  };
}
