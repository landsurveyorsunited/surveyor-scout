import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { withTopoFallback } from '../../utils/topoFallback.ts';

export interface TalentPin { key: string; city: string; state: string; lat: number; lng: number; count: number }
export interface TalentOrigin { label: string; lat: number; lng: number }

/** One numbered pin per city (never a person's exact spot), the "distance from" point and its radius. */
export const TalentMap: React.FC<{ pins: TalentPin[]; origin?: TalentOrigin | null; radiusMiles?: number; onPick: (pin: TalentPin) => void }> = ({ pins, origin, radiusMiles, onPick }) => {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const lastBounds = useRef<L.LatLngBounds | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;

  useEffect(() => {
    if (!box.current) return;
    const map = L.map(box.current, { zoomControl: true, attributionControl: true }).setView([39.5, -98.35], 4);
    const base = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', { attribution: 'Tiles &copy; Esri', maxZoom: 16 }).addTo(map);
    const stop = withTopoFallback(map, base);
    mapRef.current = map;
    layer.current = L.layerGroup().addTo(map);
    // A map built before its box has a size picks the wrong zoom; measure again once laid out.
    // On phones the map starts hidden, so it is fitted again when it gets a size.
    const ro = new ResizeObserver(() => {
      map.invalidateSize();
      if (lastBounds.current?.isValid() && box.current?.offsetWidth) map.fitBounds(lastBounds.current.pad(0.2), { maxZoom: 9, animate: false });
    });
    ro.observe(box.current);
    return () => { ro.disconnect(); stop?.(); map.remove(); mapRef.current = null; };
  }, []);

  const key = pins.map((p) => `${p.key}:${p.count}`).join('|') + (origin ? `@${origin.lat},${origin.lng},${radiusMiles || 0}` : '');
  useEffect(() => {
    const map = mapRef.current, group = layer.current;
    if (!map || !group) return;
    group.clearLayers();
    const bounds = L.latLngBounds([]);
    for (const p of pins) {
      const size = p.count > 9 ? 34 : 28;
      const icon = L.divIcon({ className: '', iconSize: [size, size], iconAnchor: [size / 2, size / 2],
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:#ff9900;color:#000;font:800 12px/1 system-ui;display:flex;align-items:center;justify-content:center;border:2px solid #111827;box-shadow:0 2px 6px rgba(0,0,0,.5)">${p.count}</div>` });
      L.marker([p.lat, p.lng], { icon, title: `${p.city}, ${p.state}` }).addTo(group)
        .bindTooltip(`${p.city}, ${p.state}: ${p.count} surveyor${p.count === 1 ? '' : 's'}`)
        .on('click', () => pick.current(p));
      bounds.extend([p.lat, p.lng]);
    }
    if (origin) {
      L.circleMarker([origin.lat, origin.lng], { radius: 7, color: '#111827', weight: 3, fillColor: '#ffffff', fillOpacity: 1 }).addTo(group).bindTooltip(origin.label);
      bounds.extend([origin.lat, origin.lng]);
      if (radiusMiles) {
        const ring = L.circle([origin.lat, origin.lng], { radius: radiusMiles * 1609.34, color: '#38bdf8', weight: 1.5, fillOpacity: 0.06, interactive: false }).addTo(group);
        bounds.extend(ring.getBounds());
      }
    }
    lastBounds.current = bounds;
    const fit = () => { map.invalidateSize(); if (bounds.isValid()) map.fitBounds(bounds.pad(0.2), { maxZoom: 9, animate: false }); };
    fit();
    const t = setTimeout(fit, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return <div ref={box} className="w-full h-full min-h-[280px] z-0 relative bg-gray-900" role="img" aria-label="Map of surveyors by city" />;
};
