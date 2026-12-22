import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { withTopoFallback, TOPO_URL } from '../../../utils/topoFallback.ts';

import { PinProofRecord, MonumentRecord, GeometryTrustTier } from '../../../types/pinproof.ts';
import { Layers, Compass, Maximize2, ShieldCheck, AlertTriangle, Eye, EyeOff, MapPin, ZoomIn, ZoomOut } from 'lucide-react';

interface PinProofMapProps {
  property: PinProofRecord;
  interactive?: boolean;
  height?: string;
  onSelectMonument?: (monument: MonumentRecord) => void;
  showAllLayersDefault?: boolean;
}

export const PinProofMap: React.FC<PinProofMapProps> = ({
  property,
  interactive = true,
  height = '480px',
  onSelectMonument,
  showAllLayersDefault = true
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [activeTileLayer, setActiveTileLayer] = useState<'street' | 'satellite' | 'birdseye' | 'topo'>('satellite');
  const [showApproxParcel, setShowApproxParcel] = useState(showAllLayersDefault);
  const [showSurveyedBoundary, setShowSurveyedBoundary] = useState(showAllLayersDefault);
  const [showMonuments, setShowMonuments] = useState(showAllLayersDefault);
  const [selectedMonument, setSelectedMonument] = useState<MonumentRecord | null>(null);

  const isVerified = property.status === 'surveyor_verified';
  const hasBoundary = property.boundaryGeometry && property.boundaryGeometry.coordinates.length > 2;

  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Default center from property address
    const centerLat = property.address.latitude || 30.3664;
    const centerLng = property.address.longitude || -97.7558;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [centerLat, centerLng],
        zoom: 18,
        maxZoom: 22,
        zoomSnap: 0.25,
        zoomControl: false,
        attributionControl: false,
        dragging: interactive,
        scrollWheelZoom: interactive,
        doubleClickZoom: interactive
      });

      // Add zoom control to bottom-right
      if (interactive) {
        L.control.zoom({ position: 'bottomright' }).addTo(map);
      }

      mapInstanceRef.current = map;
      layerGroupRef.current = L.layerGroup().addTo(map);
    }

    const map = mapInstanceRef.current;
    if (!map) return;

    // Tile layers
    map.eachLayer((layer) => {
      if (layer instanceof L.TileLayer) {
        map.removeLayer(layer);
      }
    });

    let tileUrl = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
    if (activeTileLayer === 'street') {
      tileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    } else if (activeTileLayer === 'topo') {
      tileUrl = TOPO_URL;
    }

    const base = L.tileLayer(tileUrl, { maxNativeZoom: activeTileLayer === 'topo' ? 17 : 19, maxZoom: 22 }).addTo(map);
    withTopoFallback(map, base);
    if (activeTileLayer === 'birdseye') {
      // Birds Eye View: imagery with roads and place names on top.
      ['World_Transportation', 'World_Boundaries_and_Places'].forEach(name => {
        L.tileLayer(`https://server.arcgisonline.com/ArcGIS/rest/services/Reference/${name}/MapServer/tile/{z}/{y}/{x}`, { maxNativeZoom: 19, maxZoom: 22 }).addTo(map);
      });
    }

    // Render Geometries & Monuments
    if (layerGroupRef.current) {
      layerGroupRef.current.clearLayers();

      const bounds: L.LatLngBounds = L.latLngBounds([]);

      // 1. Render Boundary Geometry
      if (hasBoundary && property.boundaryGeometry) {
        const coords: [number, number][] = property.boundaryGeometry.coordinates.map((pt: number[]) => [pt[1], pt[0]] as [number, number]);
        coords.forEach((pt: [number, number]) => bounds.extend(pt));

        if (isVerified && showSurveyedBoundary) {
          // Solid Emerald Line for Surveyor Verified
          const verifiedPolygon = L.polygon(coords, {
            color: '#10B981', // emerald-500
            weight: 4,
            opacity: 0.95,
            fillColor: '#059669',
            fillOpacity: 0.18,
            dashArray: undefined
          });

          verifiedPolygon.bindTooltip(
            `<div class="p-1 font-sans text-xs">
              <div class="font-bold text-emerald-800 flex items-center gap-1">
                <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
                Certified Boundary Survey
              </div>
              <div class="text-gray-600 mt-0.5">Verified by ${property.surveyorVerification?.surveyorName || 'Licensed Surveyor'}</div>
            </div>`,
            { permanent: false, direction: 'top' }
          );

          layerGroupRef.current.addLayer(verifiedPolygon);
        }

        // Always or optionally render dashed approximate parcel line if available
        if (showApproxParcel) {
          const approxOffsetCoords: [number, number][] = coords.map((pt: [number, number]) => [pt[0], pt[1]] as [number, number]);
          const approxPolygon = L.polygon(approxOffsetCoords, {
            color: '#F59E0B', // amber-500
            weight: 2.5,
            opacity: 0.9,
            fillColor: '#FBBF24',
            fillOpacity: isVerified ? 0.05 : 0.15,
            dashArray: '8, 8' // Mandatory dashed treatment
          });

          approxPolygon.bindTooltip(
            `<div class="p-1 font-sans text-xs">
              <div class="font-bold text-amber-800 flex items-center gap-1">
                <span class="w-2 h-2 rounded-full bg-amber-500"></span>
                Approximate Parcel Reference
              </div>
              <div class="text-gray-600 mt-0.5">Not a surveyed boundary — Not for construction</div>
            </div>`,
            { permanent: false, direction: 'bottom' }
          );

          layerGroupRef.current.addLayer(approxPolygon);
        }
      } else {
        // Just center marker if geometry unavailable
        bounds.extend([centerLat, centerLng]);
        const centerMarker = L.circleMarker([centerLat, centerLng], {
          radius: 8,
          color: '#3B82F6',
          fillColor: '#60A5FA',
          fillOpacity: 0.8
        });
        layerGroupRef.current.addLayer(centerMarker);
      }

      // 2. Render Corner Monuments
      if (showMonuments && property.monuments && property.monuments.length > 0) {
        property.monuments.forEach((mon: MonumentRecord) => {
          if (mon.coordinates) {
            bounds.extend([mon.coordinates.lat, mon.coordinates.lng]);

            let markerColor = '#10B981'; // Green for found
            if (mon.status === 'set') markerColor = '#3B82F6'; // Blue for set
            if (mon.status === 'disturbed') markerColor = '#F59E0B'; // Amber for disturbed
            if (mon.status === 'inaccessible' || mon.status === 'destroyed') markerColor = '#EF4444';

            const customIcon = L.divIcon({
              className: 'custom-monument-pin',
              html: `
                <div class="relative flex items-center justify-center -translate-x-1/2 -translate-y-1/2 group cursor-pointer">
                  <div class="w-6 h-6 rounded-full flex items-center justify-center shadow-lg transition-transform hover:scale-125 border-2 border-white" style="background-color: ${markerColor}">
                    <span class="text-xs font-mono font-bold text-white">${mon.code.slice(-2)}</span>
                  </div>
                  <div class="absolute -bottom-5 left-1/2 -translate-x-1/2 bg-gray-900/90 text-white text-xs font-mono px-1 rounded shadow whitespace-nowrap hidden group-hover:block z-50">
                    ${mon.code} (${mon.status.toUpperCase()})
                  </div>
                </div>
              `,
              iconSize: [24, 24],
              iconAnchor: [12, 12]
            });

            const marker = L.marker([mon.coordinates.lat, mon.coordinates.lng], { icon: customIcon });

            marker.on('click', () => {
              setSelectedMonument(mon);
              if (onSelectMonument) onSelectMonument(mon);
            });

            layerGroupRef.current?.addLayer(marker);
          }
        });
      }

      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [40, 40], maxZoom: 19 });
      }
    }
  }, [property, activeTileLayer, showApproxParcel, showSurveyedBoundary, showMonuments, isVerified, hasBoundary, interactive]);

  const fitBounds = () => {
    if (!mapInstanceRef.current) return;
    const centerLat = property.address.latitude || 30.3664;
    const centerLng = property.address.longitude || -97.7558;
    mapInstanceRef.current.setView([centerLat, centerLng], 18);
  };

  return (
    <div className="relative w-full rounded-xl overflow-hidden border border-gray-700 bg-gray-900 shadow-xl" style={{ height }}>
      {/* Map Canvas */}
      <div ref={mapContainerRef} className="w-full h-full z-0" />

      {/* Top Left: Layer Switcher & Attribution */}
      <div className="absolute top-3 left-3 z-10 flex flex-col gap-2">
        <div className="bg-gray-900/90 backdrop-blur-md border border-gray-700 p-1.5 rounded-lg shadow-lg flex items-center gap-1">
          {([['street', 'Street Map'], ['satellite', 'Satellite'], ['birdseye', 'Birds Eye View'], ['topo', 'Topo']] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTileLayer(id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTileLayer === id ? 'bg-brand-accent text-white shadow' : 'text-gray-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Layer Visibility Toggles */}
        <div className="bg-gray-900/90 backdrop-blur-md border border-gray-700 p-2 rounded-lg shadow-lg flex flex-col gap-1.5 text-xs">
          <label className="flex items-center gap-2 cursor-pointer text-gray-200 hover:text-white">
            <input
              type="checkbox"
              checked={showSurveyedBoundary}
              onChange={(e) => setShowSurveyedBoundary(e.target.checked)}
              className="rounded border-gray-600 text-emerald-500 focus:ring-emerald-400"
            />
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-1 bg-emerald-500 rounded"></span>
              Surveyed Boundary
            </span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer text-gray-200 hover:text-white">
            <input
              type="checkbox"
              checked={showApproxParcel}
              onChange={(e) => setShowApproxParcel(e.target.checked)}
              className="rounded border-gray-600 text-amber-500 focus:ring-amber-400"
            />
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 border-b-2 border-dashed border-amber-500"></span>
              Approx. Parcel GIS
            </span>
          </label>

          {property.monuments && property.monuments.length > 0 && (
            <label className="flex items-center gap-2 cursor-pointer text-gray-200 hover:text-white">
              <input
                type="checkbox"
                checked={showMonuments}
                onChange={(e) => setShowMonuments(e.target.checked)}
                className="rounded border-gray-600 text-blue-500 focus:ring-blue-400"
              />
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
                Monuments ({property.monuments.length})
              </span>
            </label>
          )}
        </div>
      </div>

      {/* Top Right: Status Badge & Recenter Button */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={fitBounds}
          title="Reset View"
          className="p-2 bg-gray-900/90 backdrop-blur-md border border-gray-700 text-gray-300 hover:text-white rounded-lg shadow-lg transition-colors"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        {isVerified ? (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-950/90 border border-emerald-500/50 text-emerald-300 text-xs font-semibold shadow-lg backdrop-blur-md">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Surveyor Verified</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-950/90 border border-amber-500/50 text-amber-300 text-xs font-medium shadow-lg backdrop-blur-md">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
            <span>Approximate Parcel</span>
          </div>
        )}
      </div>

      {/* Bottom Center: Mandatory Professional Disclaimer Overlay */}
      <div className="absolute bottom-2 left-2 right-12 z-10 pointer-events-none">
        <div className="bg-black/75 backdrop-blur-sm border border-gray-800 text-xs text-gray-300 px-2.5 py-1 rounded shadow text-center truncate">
          {isVerified ? (
            <span>
              Certified PinProof record by <strong className="text-emerald-400">{property.surveyorVerification?.surveyorName}</strong> ({property.surveyorVerification?.licenseNumber}).
            </span>
          ) : (
            <span className="text-amber-300/90">
              Approximate GIS parcel lines shown. Not a legal survey. Not for construction or fence placement.
            </span>
          )}
        </div>
      </div>

      {/* Selected Monument Popup Sheet */}
      {selectedMonument && (
        <div className="absolute bottom-10 left-3 right-3 sm:right-auto sm:w-80 z-20 bg-gray-900/95 backdrop-blur-md border border-gray-700 rounded-xl p-3 shadow-2xl animate-fade-in">
          <div className="flex items-start justify-between pb-2 border-b border-gray-800">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-sm text-white">{selectedMonument.code}</span>
                <span className={`px-2 py-0.5 rounded text-xs font-semibold uppercase ${
                  selectedMonument.status === 'found' ? 'bg-emerald-900/60 text-emerald-300 border border-emerald-700' :
                  selectedMonument.status === 'set' ? 'bg-blue-900/60 text-blue-300 border border-blue-700' :
                  'bg-amber-900/60 text-amber-300 border border-amber-700'
                }`}>
                  {selectedMonument.status}
                </span>
              </div>
              <p className="text-xs text-gray-300 mt-1">{selectedMonument.type}</p>
            </div>
            <button
              onClick={() => setSelectedMonument(null)}
              className="text-gray-400 hover:text-white text-xs px-1.5 py-0.5"
            >
              ✕
            </button>
          </div>

          <div className="mt-2 space-y-1.5 text-xs text-gray-300">
            <div className="flex justify-between">
              <span className="text-gray-400">Material:</span>
              <span className="font-medium text-white">{selectedMonument.material}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Condition:</span>
              <span className="capitalize text-white">{selectedMonument.condition}</span>
            </div>
            {selectedMonument.coordinates && selectedMonument.isPublicCoordinates && (
              <div className="flex justify-between font-mono text-xs">
                <span className="text-gray-400">Coords:</span>
                <span className="text-emerald-400">
                  {selectedMonument.coordinates.lat.toFixed(6)}, {selectedMonument.coordinates.lng.toFixed(6)}
                </span>
              </div>
            )}
            {selectedMonument.referenceTies && selectedMonument.referenceTies.length > 0 && (
              <div className="pt-1 border-t border-gray-800">
                <span className="text-gray-400 block mb-0.5">Reference Ties:</span>
                <ul className="list-disc pl-4 text-xs text-gray-300 space-y-0.5">
                  {selectedMonument.referenceTies.map((tie: string, idx: number) => (
                    <li key={idx}>{tie}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
