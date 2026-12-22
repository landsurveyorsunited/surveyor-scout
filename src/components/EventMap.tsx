import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { AppEvent } from '../types.ts';
import { MapControls } from './MapControls.tsx';
import { TopoFallbackMap } from './TopoFallbackMap.tsx';
import { useLibreMap } from '../hooks/useLibreMap.ts';

interface EventMapProps {
  events: AppEvent[];
  selectedEventId: string | null;
  /** Event whose list card is under the pointer; its pin is highlighted. */
  hoveredEventId?: string | null;
  onEventSelect: (event: AppEvent) => void;
  /** Hotel search area from the Travel section, drawn as a ring around the venue. */
  hotelArea?: { lat: number; lng: number; miles: number } | null;
}

const US_CENTER = { lat: 39.8283, lng: -98.5795 };
const CALENDAR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" d="M6.75 2.25A.75.75 0 017.5 3v1.5h9V3A.75.75 0 0118 3v1.5h.75a3 3 0 013 3v11.25a3 3 0 01-3 3H5.25a3 3 0 01-3-3V7.5a3 3 0 013-3H6V3a.75.75 0 01.75-.75zm13.5 9a1.5 1.5 0 00-1.5-1.5H5.25a1.5 1.5 0 00-1.5 1.5v7.5a1.5 1.5 0 001.5 1.5h13.5a1.5 1.5 0 001.5-1.5v-7.5z" clip-rule="evenodd" /></svg>`;

/** Events on a MapLibre map (satellite / dark streets / topo, 3D terrain), with an OpenTopoMap fallback. */
// A circle as a 64-point polygon (miles → degrees, widened for longitude by latitude).
const ringGeo = (a: { lat: number; lng: number; miles: number }) => {
  const dLat = a.miles / 69.0, dLng = a.miles / (69.0 * Math.cos((a.lat * Math.PI) / 180));
  const pts = Array.from({ length: 65 }, (_, i) => { const t = (i / 64) * 2 * Math.PI; return [a.lng + dLng * Math.cos(t), a.lat + dLat * Math.sin(t)]; });
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [pts] } };
};

export const EventMap: React.FC<EventMapProps> = ({ events, selectedEventId, hoveredEventId = null, onEventSelect, hotelArea = null }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const markersRef = useRef<Record<string, { marker: any; el: HTMLElement; wrap: HTMLElement }>>({});
  const onSelectRef = useRef(onEventSelect);
  onSelectRef.current = onEventSelect;
  const { mapRef, libRef, ready, failed, base, setBase, is3D, toggle3D, zoomBy, fitTo } = useLibreMap(containerRef, { center: US_CENTER, zoom: 3.5 });

  const mapEvents = useMemo(() => events.filter((e) => e.coordinates && Number.isFinite(Number(e.coordinates.lat)) && Number.isFinite(Number(e.coordinates.lng))), [events]);

  // Markers: rebuilt when the list changes or the map becomes ready.
  useEffect(() => {
    const map = mapRef.current, lib = libRef.current;
    if (!ready || !map || !lib) return;
    Object.values(markersRef.current).forEach((m) => m.marker.remove());
    markersRef.current = {};
    for (const ev of mapEvents) {
      const el = document.createElement('div');
      el.className = 'event-marker';
      el.title = ev.title;
      el.innerHTML = `<div class="marker-pin">${CALENDAR_SVG}</div>`;
      el.addEventListener('click', (e) => { e.stopPropagation(); onSelectRef.current(ev); });
      const wrap = document.createElement('div');
      wrap.appendChild(el);
      const marker = new lib.Marker({ element: wrap }).setLngLat([Number(ev.coordinates!.lng), Number(ev.coordinates!.lat)]).addTo(map);
      markersRef.current[ev.id] = { marker, el, wrap };
    }
  }, [mapEvents, ready, mapRef, libRef]);

  // Highlight and fly to the selected event.
  useEffect(() => {
    Object.entries(markersRef.current).forEach(([id, { el, wrap }]) => {
      const on = id === selectedEventId;
      el.classList.toggle('selected', on);
      wrap.style.zIndex = on ? '100' : '1';
    });
    const map = mapRef.current;
    const ev = selectedEventId ? mapEvents.find((e) => e.id === selectedEventId) : null;
    if (ready && map && ev?.coordinates) {
      map.flyTo({ center: [Number(ev.coordinates.lng), Number(ev.coordinates.lat)], zoom: Math.max(map.getZoom(), 10), duration: 1200, essential: true });
    }
  }, [selectedEventId, mapEvents, ready, mapRef]);

  // Hotel area ring; redrawn after a base-map switch (a new style drops added layers).
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const draw = () => {
      if (!map.isStyleLoaded?.()) return;
      const data = hotelArea ? ringGeo(hotelArea) : { type: 'FeatureCollection', features: [] };
      const src = map.getSource('hotel-area');
      if (src) { src.setData(data); return; }
      map.addSource('hotel-area', { type: 'geojson', data });
      map.addLayer({ id: 'hotel-area-fill', type: 'fill', source: 'hotel-area', paint: { 'fill-color': '#38bdf8', 'fill-opacity': 0.08 } });
      map.addLayer({ id: 'hotel-area-line', type: 'line', source: 'hotel-area', paint: { 'line-color': '#38bdf8', 'line-width': 2, 'line-dasharray': [2, 1.5] } });
    };
    draw();
    map.on('styledata', draw);
    return () => { map.off('styledata', draw); };
  }, [hotelArea?.lat, hotelArea?.lng, hotelArea?.miles, ready, mapRef]); // eslint-disable-line react-hooks/exhaustive-deps

  // Zoom out enough to show the whole hotel area when it grows.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !hotelArea) return;
    const zoom = hotelArea.miles >= 10 ? 9.5 : hotelArea.miles >= 3 ? 11.5 : 13.2;
    map.easeTo({ center: [hotelArea.lng, hotelArea.lat], zoom, duration: 800 });
  }, [hotelArea?.miles, ready, mapRef]); // eslint-disable-line react-hooks/exhaustive-deps

  // Highlight the pin of the hovered list card (no camera move).
  useEffect(() => {
    Object.entries(markersRef.current).forEach(([id, { el, wrap }]) => {
      const on = id === hoveredEventId;
      el.classList.toggle('hovered', on);
      if (id !== selectedEventId) wrap.style.zIndex = on ? '99' : '1';
    });
  }, [hoveredEventId, selectedEventId, mapEvents, ready]);

  const handleFitAll = useCallback(() => fitTo(mapEvents.map((e) => ({ lat: Number(e.coordinates!.lat), lng: Number(e.coordinates!.lng) }))), [mapEvents, fitTo]);

  const sel = mapEvents.find((e) => e.id === selectedEventId)?.coordinates;

  return (
    <div className="w-full h-full relative">
      <style>{`
        @keyframes marker-wiggle { 0%, 100% { transform: rotate(0deg); } 25% { transform: rotate(-10deg); } 75% { transform: rotate(10deg); } }
        .event-marker { cursor: pointer; }
        .event-marker:hover .marker-pin { transform: scale(1.15); animation: marker-wiggle 0.3s ease-in-out infinite; }
        .marker-pin { color: #FF9900; background: #1F2937; padding: 6px; border-radius: 50%; border: 2px solid #FF9900; box-shadow: 0 4px 10px rgba(0,0,0,0.6); transition: transform 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275); }
        .marker-pin svg { width: 22px; height: 22px; display: block; }
        .event-marker.hovered .marker-pin { background: #FF9900; color: #1F2937; transform: scale(1.25); }
        .event-marker.selected .marker-pin { background: #FF9900; border-color: white; color: #1F2937; transform: scale(1.3); }
        .maplibregl-ctrl-attrib { font-size: 10px; }
      `}</style>
      <div ref={containerRef} className="w-full h-full rounded-lg overflow-hidden border border-gray-700" />
      {failed && (
        <div className="absolute inset-0 rounded-lg overflow-hidden border border-gray-700">
          <TopoFallbackMap
            points={mapEvents.map((e) => ({ id: e.id, lat: Number(e.coordinates!.lat), lng: Number(e.coordinates!.lng), label: e.title }))}
            center={sel ? { lat: Number(sel.lat), lng: Number(sel.lng) } : US_CENTER}
            zoom={sel ? 10 : 4}
            selectedId={selectedEventId}
            onSelect={(id) => { const ev = mapEvents.find((e) => e.id === id); if (ev) onEventSelect(ev); }}
          />
        </div>
      )}
      {!failed && (
        <MapControls
          onZoomIn={() => zoomBy(1)}
          onZoomOut={() => zoomBy(-1)}
          onFitAll={handleFitAll}
          onToggle3D={toggle3D}
          onToggleMapType={() => setBase(base === 'satellite' ? 'roadmap' : base === 'roadmap' ? 'topo' : 'satellite')}
          is3D={is3D}
          mapType={base === 'satellite' ? 'satellite' : 'roadmap'}
        />
      )}
    </div>
  );
};
