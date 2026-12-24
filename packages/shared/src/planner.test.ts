import { expect, test } from 'vitest';
import { planRoutes, straightLineMinutes, type Stop } from './planner';

const depot = { lat: -33.4297, lng: -70.6498 };
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const stops = (n: number): Stop[] => Array.from({ length: n }, (_, i) => ({
  id: `s${i}`, lat: -33.38 - rnd() * 0.12, lng: -70.58 - rnd() * 0.13, boxes: 1 + Math.floor(rnd() * 3),
}));

test('40 pedidos: todos asignados una vez y sin pasar la capacidad', () => {
  const s = stops(40);
  const trucks = [{ id: 'a', capacity: 45 }, { id: 'b', capacity: 45 }, { id: 'c', capacity: 30 }];
  const { routes, unassigned } = planRoutes(depot, s, trucks);
  expect(unassigned).toEqual([]);
  expect(routes.flatMap((r) => r.stopIds).sort()).toEqual(s.map((x) => x.id).sort());
  for (const r of routes) {
    const load = r.stopIds.reduce((sum, id) => sum + s.find((x) => x.id === id)!.boxes, 0);
    expect(load).toBeLessThanOrEqual(trucks.find((t) => t.id === r.truckId)!.capacity);
  }
});

test('encuentra el orden óptimo en rutas chicas de un camión', () => {
  const permute = (a: Stop[]): Stop[][] => a.length < 2 ? [a] : a.flatMap((x, i) => permute([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
  const length = (p: Stop[]) => p.reduce((sum, x, i) => sum + straightLineMinutes(i ? p[i - 1]! : depot, x), 0);
  for (let k = 0; k < 10; k++) {
    const s = stops(6);
    const best = Math.min(...permute(s).map(length));
    const got = planRoutes(depot, s, [{ id: 'a', capacity: 99 }]).routes[0]!.stopIds.map((id) => s.find((x) => x.id === id)!);
    expect(length(got)).toBeLessThanOrEqual(best * 1.1);
  }
});

test('lo que no cabe se informa, no se pierde', () => {
  const s = stops(5).map((x) => ({ ...x, boxes: 2 }));
  const { routes, unassigned } = planRoutes(depot, s, [{ id: 'a', capacity: 6 }]);
  expect(routes[0]!.stopIds).toHaveLength(3);
  expect(unassigned).toHaveLength(2);
});
