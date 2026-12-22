import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { makeTopoLayer } from '../utils/topoFallback.ts';

export interface TopoPoint {
  id: string;
  lat: number;
  lng: number;
  label: string;
}

interface TopoFallbackMapProps {
  points: TopoPoint[];
  center: { lat: number; lng: number };
  zoom: number;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  className?: string;
}

const pin = (selected: boolean) => L.divIcon({
  className: '',
  html: `<div style="width:${selected ? 22 : 16}px;height:${selected ? 22 : 16}px;border-radius:9999px;background:#ff9900;border:3px solid ${selected ? '#fff' : '#111827'};box-shadow:0 2px 8px rgba(0,0,0,.5)"></div>`,
  iconSize: selected ? [22, 22] : [16, 16],
  iconAnchor: selected ? [11, 11] : [8, 8],
});

/** Leaflet + OpenTopoMap stand-in for the Google maps, used when Google Maps can't load. */
export const TopoFallbackMap: React.FC<TopoFallbackMapProps> = ({ points, center, zoom, selectedId, onSelect, className = 'w-full h-full' }) => {
  const ref = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!ref.current) return;
    const map = L.map(ref.current, { zoomControl: true, attributionControl: true }).setView([center.lat, center.lng], zoom);
    makeTopoLayer().addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(ref.current);
    return () => { ro.disconnect(); map.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const group = layerRef.current;
    if (!group) return;
    group.clearLayers();
    for (const p of points) {
      if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
      const selected = p.id === selectedId;
      L.marker([p.lat, p.lng], { icon: pin(selected), zIndexOffset: selected ? 1000 : 0, title: p.label })
        .bindTooltip(p.label, { direction: 'top', offset: [0, -8] })
        .on('click', () => onSelectRef.current?.(p.id))
        .addTo(group);
    }
  }, [points, selectedId]);

  useEffect(() => {
    mapRef.current?.setView([center.lat, center.lng], Math.min(zoom, 17));
  }, [center.lat, center.lng, zoom]);

  return <div ref={ref} className={className} style={{ background: '#111827' }} />;
};
