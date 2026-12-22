import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { withTopoFallback } from '../../utils/topoFallback.ts';

interface Spot { state: string; county: string; requests: number; lat?: number; lng?: number }

/** Counties with requests the firm does not cover: one circle each, sized by how many requests came from there. */
export const DemandMap: React.FC<{ spots: Spot[]; home?: { lat: number; lng: number } }> = ({ spots, home }) => {
  const ref = useRef<HTMLDivElement>(null);
  const points = spots.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng));
  const key = points.map((p) => `${p.county}${p.requests}`).join('|') + (home ? `${home.lat},${home.lng}` : '');

  useEffect(() => {
    if (!ref.current || !points.length) return;
    const map = L.map(ref.current, { zoomControl: false, scrollWheelZoom: false, attributionControl: true });
    const base = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', { attribution: 'Tiles &copy; Esri', maxZoom: 16 }).addTo(map);
    const stopFallback = withTopoFallback(map, base);
    const max = Math.max(...points.map((p) => p.requests));
    const bounds = L.latLngBounds([]);
    for (const p of points) {
      const ll = L.latLng(p.lat!, p.lng!);
      bounds.extend(ll);
      L.circleMarker(ll, { radius: 8 + 14 * Math.sqrt(p.requests / max), color: '#F59E0B', weight: 2, fillColor: '#F59E0B', fillOpacity: 0.35 })
        .addTo(map).bindTooltip(`${p.county}, ${p.state}: ${p.requests} request${p.requests === 1 ? '' : 's'}`);
    }
    if (home && Number.isFinite(home.lat) && Number.isFinite(home.lng)) {
      const ll = L.latLng(home.lat, home.lng);
      bounds.extend(ll);
      L.circleMarker(ll, { radius: 6, color: '#111827', weight: 3, fillColor: '#ffffff', fillOpacity: 1 }).addTo(map).bindTooltip('Your office');
    }
    // Fit once now and again after layout: a map built before its box has a size picks the wrong zoom.
    const fit = () => { map.invalidateSize(); map.fitBounds(bounds.pad(0.3), { maxZoom: 9, animate: false }); };
    fit();
    const t = setTimeout(fit, 200);
    return () => { clearTimeout(t); stopFallback?.(); map.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!points.length) return null;
  return <div ref={ref} className="mt-3 h-56 rounded-lg overflow-hidden border border-gray-700 z-0 relative" role="img" aria-label="Map of requests outside your coverage" />;
};
