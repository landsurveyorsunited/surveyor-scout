import React, { useEffect, useRef, useState } from 'react';
import type { FirmResult, Place } from '../../services/directoryV2.ts';

/**
 * Map of the same results as the list. Exact office pins are solid; approximate ones are dashed rings.
 * Any failure (library, tiles) is reported up so the page falls back to the list.
 */
export const ResultsMap: React.FC<{ results: FirmResult[]; place: Place | null; selectedId: string | null; onSelect: (id: string) => void; onFail: (why: string) => void }> = ({ results, place, selectedId, onSelect, onFail }) => {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const layer = useRef<any>(null);
  const markers = useRef(new Map<string, any>());
  const L = useRef<any>(null);
  const [tileTrouble, setTileTrouble] = useState(false);
  // The map loads asynchronously: always draw the newest props, not the ones from the first render.
  const latest = useRef({ results, place, onSelect });
  latest.current = { results, place, onSelect };

  useEffect(() => {
    let cancelled = false;
    import('leaflet').then((mod) => {
      if (cancelled || !el.current) return;
      try {
        L.current = mod.default || mod;
        map.current = L.current.map(el.current, { zoomControl: true, attributionControl: true }).setView([39.5, -98.35], 4);
        let errors = 0;
        L.current.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap contributors' })
          .on('tileerror', () => { if (++errors >= 4) setTileTrouble(true); }).addTo(map.current);
        layer.current = L.current.layerGroup().addTo(map.current);
        draw();
      } catch (e: any) { onFail(e?.message || 'Map could not start'); }
    }).catch(() => !cancelled && onFail('Map library did not load'));
    return () => { cancelled = true; try { map.current?.remove(); } catch { /* already gone */ } map.current = null; };
  }, []);

  const draw = () => {
    const Lf = L.current;
    if (!Lf || !layer.current) return;
    const { results, place, onSelect } = latest.current;
    layer.current.clearLayers(); markers.current.clear();
    const bounds: [number, number][] = [];
    if (place && Number.isFinite(place.lat) && Number.isFinite(place.lng)) {
      Lf.circleMarker([place.lat, place.lng], { radius: 9, color: '#38bdf8', weight: 3, fillOpacity: 0.3 }).bindTooltip(`Property area: ${place.label}`).addTo(layer.current);
      bounds.push([place.lat!, place.lng!]);
    }
    for (const r of results) {
      const p = r.office;
      if (!p || !Number.isFinite(p.lat)) continue;
      const color = r.coverage.group === 'covered' ? '#ff9900' : r.coverage.group === 'outside' ? '#6b7280' : '#eab308';
      const approx = p.precision !== 'address';
      const m = approx
        ? Lf.circle([p.lat, p.lng], { radius: 4000, color, weight: 2, dashArray: '6 6', fillOpacity: 0.12 })
        : Lf.circleMarker([p.lat, p.lng], { radius: 8, color, weight: 2, fillOpacity: 0.8 });
      m.bindTooltip(approx ? `${r.name}: approximate location (${p.approximateReason || 'not an exact office address'})` : `${r.name}: office`).on('click', () => onSelect(r.id)).addTo(layer.current);
      markers.current.set(r.id, m);
      bounds.push([p.lat, p.lng]);
    }
    try { if (bounds.length) map.current.fitBounds(bounds, { padding: [30, 30], maxZoom: 11 }); } catch { /* ignore */ }
  };
  useEffect(draw, [results, place]);
  useEffect(() => {
    for (const [id, m] of markers.current) m.setStyle?.({ weight: id === selectedId ? 5 : 2 });
    const m = selectedId && markers.current.get(selectedId);
    if (m && map.current) { try { map.current.panTo(m.getLatLng()); m.openTooltip(); } catch { /* ignore */ } }
  }, [selectedId]);

  return (
    <div className="relative w-full h-full min-h-[320px]">
      <div ref={el} className="absolute inset-0 rounded-xl overflow-hidden" role="region" aria-label="Map of results. The list has the same firms." />
      <div className="absolute bottom-2 left-2 z-[500] text-xs bg-gray-900/90 text-gray-200 rounded px-2 py-1 pointer-events-none">
        <span className="text-brand-accent">●</span> serves · <span className="text-yellow-400">●</span> unconfirmed · <span className="text-gray-400">●</span> outside area · dashed = approximate
      </div>
      {tileTrouble && <div role="status" className="absolute top-2 left-2 right-2 z-[500] text-xs bg-amber-900/90 text-amber-100 rounded px-2 py-1">Map images aren't loading. Pins still work, and the list has every result.</div>}
    </div>
  );
};
