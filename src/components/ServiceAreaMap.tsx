import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { withTopoFallback } from '../utils/topoFallback.ts';

import { Location } from '../types.ts';
import { MapPinIcon, LocationArrowIcon } from './icons.tsx';

interface ServiceAreaMapProps {
  companyName: string;
  location: Location;
  serviceRadiusMiles?: number;
  addressLabel: string;
  serviceAreas?: string[];
}

export const ServiceAreaMap: React.FC<ServiceAreaMapProps> = ({
  companyName,
  location,
  serviceRadiusMiles,
  addressLabel,
  serviceAreas = [],
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  // Only a radius the firm actually gave is drawn; otherwise the map just marks the office.
  const safeRadiusMiles = Number(serviceRadiusMiles) > 0 ? Math.max(5, Math.min(250, Number(serviceRadiusMiles))) : null;
  const radiusMeters = safeRadiusMiles ? safeRadiusMiles * 1609.34 : 0;

  useEffect(() => {
    if (!containerRef.current) return;

    // Cleanup any prior instance before recreating
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const lat = Number(location?.lat) || 39.8283;
    const lng = Number(location?.lng) || -98.5795;

    const map = L.map(containerRef.current, {
      center: [lat, lng],
      zoom: 9,
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: false,
    });

    const base = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
      attribution: 'Tiles &copy; Esri',
      maxZoom: 18,
    }).addTo(map);
    withTopoFallback(map, base);

    const circle = radiusMeters ? L.circle([lat, lng], {
      radius: radiusMeters,
      color: '#F59E0B',
      weight: 2,
      opacity: 0.9,
      fillColor: '#F59E0B',
      fillOpacity: 0.14,
      dashArray: '6 4',
    }).addTo(map) : null;

    // Custom high-contrast HQ pin marker (no external icon PNG dependencies)
    const pinIcon = L.divIcon({
      className: 'surveyor-hq-pin',
      html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:#F59E0B;border:3px solid #111827;box-shadow:0 4px 12px rgba(0,0,0,0.6);">
        <div style="width:8px;height:8px;border-radius:9999px;background:#111827;"></div>
      </div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    L.marker([lat, lng], { icon: pinIcon })
      .addTo(map)
      .bindPopup(
        `<div style="font-family:system-ui,sans-serif;font-size:12px;color:#111827;">
          <strong>${companyName.replace(/</g, '&lt;')}</strong><br/>
          ${addressLabel.replace(/</g, '&lt;')}<br/>
          ${safeRadiusMiles ? `<span style="color:#b45309;font-weight:600;">${safeRadiusMiles} mi service radius</span>` : ''}
        </div>`
      );

    // Fit map cleanly to the coverage radius
    try {
      if (circle) map.fitBounds(circle.getBounds(), { padding: [28, 28], maxZoom: 11 });
      else map.setView([lat, lng], 11);
    } catch {
      map.setView([lat, lng], 9);
    }

    // Ensure tiles size properly inside flex/grid containers
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    mapRef.current = map;

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
    };
  }, [companyName, location.lat, location.lng, radiusMeters, safeRadiusMiles, addressLabel]);

  const handleZoom = (delta: number) => {
    if (!mapRef.current) return;
    mapRef.current.setZoom(mapRef.current.getZoom() + delta);
  };

  const handleRecenter = () => {
    if (!mapRef.current) return;
    mapRef.current.setView([location.lat, location.lng], 9, { animate: true });
  };

  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    addressLabel || `${location.lat},${location.lng}`
  )}`;

  return (
    <div className="bg-gray-900/70 border border-gray-800 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <MapPinIcon className="w-4 h-4 text-brand-accent" />
            {safeRadiusMiles ? 'Office and travel radius' : 'Office location'}
          </h3>
          <p className="text-xs text-gray-400 mt-0.5 tabular-nums">
            {safeRadiusMiles ? `Within ${safeRadiusMiles} miles of ${addressLabel}` : addressLabel}
          </p>
        </div>
        <a
          href={directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-xs font-semibold text-gray-200 transition-colors"
        >
          <LocationArrowIcon className="w-3.5 h-3.5 text-brand-accent" />
          Get Directions
        </a>
      </div>

      {/* Interactive Leaflet Map Canvas */}
      <div className="relative h-72 sm:h-80 w-full bg-gray-950">
        <div ref={containerRef} className="h-full w-full z-0" />

        {/* Map Controls */}
        <div className="absolute top-3 right-3 z-[400] flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => handleZoom(1)}
            aria-label="Zoom in service area map"
            className="w-9 h-9 rounded-lg bg-gray-900/90 hover:bg-gray-800 border border-gray-700 text-white font-bold text-base flex items-center justify-center shadow-md"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            aria-label="Zoom out service area map"
            className="w-9 h-9 rounded-lg bg-gray-900/90 hover:bg-gray-800 border border-gray-700 text-white font-bold text-base flex items-center justify-center shadow-md"
          >
            −
          </button>
          <button
            type="button"
            onClick={handleRecenter}
            aria-label="Center map on surveyor office"
            title="Center on office"
            className="w-9 h-9 rounded-lg bg-gray-900/90 hover:bg-gray-800 border border-gray-700 text-brand-accent flex items-center justify-center shadow-md"
          >
            <MapPinIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Bottom Coordinates Overlay */}
        <div className="absolute bottom-3 left-3 z-[400] bg-gray-950/85 backdrop-blur-sm border border-gray-800 rounded-lg px-3 py-1.5 text-xs text-gray-300 tabular-nums">
          Office: {Number(location.lat).toFixed(4)}° N, {Math.abs(Number(location.lng)).toFixed(4)}° W{safeRadiusMiles ? ` · ${safeRadiusMiles} mi radius` : ''}
        </div>
      </div>

      {/* Service Area Communities Footer */}
      {serviceAreas.length > 0 && (
        <div className="px-5 py-3.5 bg-gray-950/50 border-t border-gray-800">
          <p className="text-xs text-gray-400">
            <span className="font-semibold text-gray-200">Regions served:</span>{' '}
            {serviceAreas.join(' · ')}
          </p>
        </div>
      )}
    </div>
  );
};
