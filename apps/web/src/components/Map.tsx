'use client';
import type * as L from 'leaflet';
import { useEffect, useRef } from 'react';

export type Marker = { id: string; lat: number; lng: number; text: string; title: string; color: string; size?: number };
export type Line = { id: string; points: [number, number][]; color: string; dashed?: boolean };

export function LiveMap({ markers, lines = [], center, onPick, className = 'h-72' }: {
  markers: Marker[]; lines?: Line[]; center: { lat: number; lng: number }; onPick?: (p: { lat: number; lng: number }) => void; className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<{ L: typeof L; map: L.Map; layer: L.LayerGroup; shape: string } | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const draw = useRef(() => {});
  draw.current = () => {
    const m = map.current;
    if (!m) return;
    m.layer.clearLayers();
    for (const l of lines) if (l.points.length > 1) m.L.polyline(l.points, { color: l.color, weight: 5, opacity: 0.8, dashArray: l.dashed ? '2 9' : undefined }).addTo(m.layer);
    for (const k of markers) {
      const s = k.size ?? 30;
      const el = document.createElement('span');
      el.className = 'pin';
      el.style.cssText = `width:${s}px;height:${s}px;background:${k.color}`;
      el.textContent = k.text;
      const marker = m.L.marker([k.lat, k.lng], { icon: m.L.divIcon({ html: el, className: '', iconSize: [s, s] }), title: k.title, alt: k.title, draggable: !!pick.current, zIndexOffset: s > 32 ? 1000 : 0 }).addTo(m.layer);
      marker.on('dragend', () => { const p = marker.getLatLng(); pick.current?.({ lat: p.lat, lng: p.lng }); });
    }
    // Reencuadra solo si aparecen o desaparecen puntos, no cada vez que se mueve el camión.
    const shape = pick.current ? `${center.lat},${center.lng}` : markers.map((k) => k.id).sort().join();
    if (shape !== m.shape) {
      m.shape = shape;
      if (markers.length > 1) m.map.fitBounds(markers.map((k) => [k.lat, k.lng] as [number, number]), { padding: [36, 36], maxZoom: 16, animate: false });
      else m.map.setView([center.lat, center.lng], 15, { animate: false });
    }
  };
  useEffect(() => {
    let dead = false;
    void import('leaflet').then((mod) => {
      if (dead || !box.current) return;
      const Lf = (mod as unknown as { default?: typeof L }).default ?? mod;
      const m = Lf.map(box.current, { zoomControl: true }).setView([center.lat, center.lng], 13);
      Lf.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
      m.attributionControl.setPrefix(false);
      m.on('click', (e) => pick.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
      map.current = { L: Lf, map: m, layer: Lf.layerGroup().addTo(m), shape: '' };
      draw.current();
    });
    return () => { dead = true; map.current?.map.remove(); map.current = null; };
    // El mapa se crea una vez; los cambios se dibujan en el efecto de abajo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { draw.current(); });
  return <div ref={box} role="region" aria-label="Mapa" className={`w-full bg-mist ${className}`} />;
}
