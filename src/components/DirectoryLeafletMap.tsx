import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { withTopoFallback } from '../utils/topoFallback.ts';

import { Company, Location } from '../types.ts';
import {
  LocationArrowIcon,
  MapPinIcon,
  ShieldCheckIcon,
  StarIcon,
  XIcon,
} from './icons.tsx';

interface DirectoryLeafletMapProps {
  companies: Company[];
  hoveredCompanyId: string | null;
  selectedCompanyId?: string | null;
  onCompanySelect: (company: Company) => void;
  onCompanyHover?: (companyId: string | null) => void;
  center: Location;
  zoom: number;
  userLocation?: Location | null;
  onMyLocationClick?: () => void;
  onUserLocationFound?: (location: Location) => void;
  isLocating?: boolean;
  reducedMotion?: boolean;
}

type TileStyleId = 'dark' | 'street' | 'satellite' | 'birdseye' | 'topo';

const ESRI_IMAGERY = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ESRI_IMAGERY_ATTRIBUTION = 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, GIS User Community';

const TILE_LAYERS: Record<TileStyleId, { label: string; url: string; attribution: string; maxZoom: number; labels?: string[] }> = {
  dark: {
    label: 'Dark',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    maxZoom: 16,
  },
  street: {
    label: 'Street Map',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
  satellite: {
    label: 'Satellite',
    url: ESRI_IMAGERY,
    attribution: ESRI_IMAGERY_ATTRIBUTION,
    maxZoom: 19,
  },
  birdseye: {
    label: 'Birds Eye View',
    url: ESRI_IMAGERY,
    attribution: ESRI_IMAGERY_ATTRIBUTION,
    maxZoom: 19,
    // Imagery with roads and place names drawn over it.
    labels: [
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    ],
  },
  topo: {
    label: 'Topo',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap &copy; OpenTopoMap',
    maxZoom: 17,
  },
};

const TILE_STYLE_ORDER: TileStyleId[] = ['dark', 'street', 'satellite', 'birdseye', 'topo'];
const MAP_MAX_ZOOM = 22;

const US_CENTER: [number, number] = [39.8283, -98.5795];
const US_ZOOM = 4;
const MY_LOCATION_HIGH_ZOOM = 16;
const TILE_FADE_MS = 180;

interface MarkerCluster {
  type: 'cluster';
  id: string;
  lat: number;
  lng: number;
  companies: Company[];
}

interface SingleMarker {
  type: 'single';
  company: Company;
}

const getClusterCellSize = (zoom: number): number => {
  if (zoom <= 4) return 3.2;
  if (zoom <= 5) return 1.8;
  if (zoom <= 6) return 1.0;
  if (zoom <= 8) return 0.45;
  if (zoom <= 10) return 0.14;
  return 0;
};

type MapMarker = {
  marker: L.Marker;
  item: MarkerCluster | SingleMarker;
};

const buildClusters = (valid: Company[], zoom: number): Array<MarkerCluster | SingleMarker> => {
  const cellSize = valid.length <= 65 ? 0 : getClusterCellSize(zoom);
  if (cellSize === 0) {
    return valid.map((company) => ({ type: 'single', company }));
  }

  const buckets = new Map<string, Company[]>();
  valid.forEach((company) => {
    const latKey = Math.floor(company.location.lat / cellSize);
    const lngKey = Math.floor(company.location.lng / cellSize);
    const key = `${latKey}:${lngKey}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.push(company);
    } else {
      buckets.set(key, [company]);
    }
  });

  const results: Array<MarkerCluster | SingleMarker> = [];
  buckets.forEach((bucketCompanies, key) => {
    if (bucketCompanies.length === 1) {
      results.push({ type: 'single', company: bucketCompanies[0] });
    } else {
      const avgLat =
        bucketCompanies.reduce((sum, c) => sum + Number(c.location.lat), 0) / bucketCompanies.length;
      const avgLng =
        bucketCompanies.reduce((sum, c) => sum + Number(c.location.lng), 0) / bucketCompanies.length;
      results.push({
        type: 'cluster',
        id: key,
        lat: avgLat,
        lng: avgLng,
        companies: bucketCompanies,
      });
    }
  });

  return results;
};

const companyPinIcon = L.divIcon({
  className: 'surveyor-pin-icon',
  html: '<div class="surveyor-pin-dot"></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

const clusterIcon = (count: number) => {
  const size = count >= 50 ? 44 : count >= 15 ? 38 : 32;
  return L.divIcon({
    className: 'surveyor-cluster-icon',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:#ff9900;color:#111827;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;border:3px solid #111827;box-shadow:0 4px 12px rgba(0,0,0,0.45);font-variant-numeric:tabular-nums;">${count}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
};

const makeTileLayer = (style: TileStyleId, opacity = 1) => {
  const config = TILE_LAYERS[style];
  return L.tileLayer(config.url, {
    opacity,
    attribution: config.attribution,
    maxNativeZoom: config.maxZoom,
    maxZoom: MAP_MAX_ZOOM,
    className: 'scout-basemap',
  });
};

const makeLabelsLayer = (style: TileStyleId) => {
  const urls = TILE_LAYERS[style].labels;
  if (!urls) return null;
  return L.layerGroup(urls.map(url => L.tileLayer(url, {
    maxNativeZoom: 19,
    maxZoom: MAP_MAX_ZOOM,
    pane: 'overlayPane',
    className: 'scout-basemap',
  })));
};

const createPopupElement = (company: Company, onOpenProfile: (company: Company) => void): HTMLElement => {
  const wrap = document.createElement('div');
  wrap.style.fontFamily = 'system-ui, -apple-system, sans-serif';
  wrap.style.minWidth = '200px';
  wrap.style.color = '#111827';

  const title = document.createElement('div');
  title.style.fontWeight = '700';
  title.style.fontSize = '13px';
  title.style.marginBottom = '3px';
  title.textContent = company.name;
  wrap.appendChild(title);

  const meta = document.createElement('div');
  meta.style.fontSize = '11px';
  meta.style.color = '#4B5563';
  meta.style.marginBottom = '6px';
  const loc = [company.address?.city, company.address?.state].filter(Boolean).join(', ');
  const ratingStr = company.reviewCount > 0 ? `${company.rating.toFixed(1)} ★ (${company.reviewCount})` : 'New';
  meta.textContent = [loc, ratingStr].filter(Boolean).join(' · ');
  wrap.appendChild(meta);

  if (company.services && company.services.length > 0) {
    const services = document.createElement('div');
    services.style.fontSize = '11px';
    services.style.color = '#374151';
    services.style.marginBottom = '8px';
    services.textContent = company.services.slice(0, 2).join(' · ');
    wrap.appendChild(services);
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'View Profile';
  btn.style.background = '#ff9900';
  btn.style.color = '#111827';
  btn.style.border = 'none';
  btn.style.borderRadius = '6px';
  btn.style.padding = '5px 10px';
  btn.style.fontSize = '11px';
  btn.style.fontWeight = '700';
  btn.style.cursor = 'pointer';
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onOpenProfile(company);
  });
  wrap.appendChild(btn);

  return wrap;
};

const createUserLocationPopup = (
  loc: Location,
  accuracyMeters: number | null,
  onRecenter: () => void
): HTMLElement => {
  const wrap = document.createElement('div');
  wrap.style.fontFamily = 'system-ui, -apple-system, sans-serif';
  wrap.style.minWidth = '195px';
  wrap.style.color = '#111827';

  const title = document.createElement('div');
  title.style.fontWeight = '700';
  title.style.fontSize = '13px';
  title.style.marginBottom = '3px';
  title.textContent = 'Your Current GPS Position';
  wrap.appendChild(title);

  const coords = document.createElement('div');
  coords.style.fontSize = '11px';
  coords.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';
  coords.style.color = '#1f2937';
  coords.style.marginBottom = '4px';
  coords.textContent = `${loc.lat.toFixed(6)}, ${loc.lng.toFixed(6)}`;
  wrap.appendChild(coords);

  if (accuracyMeters && Number.isFinite(accuracyMeters)) {
    const acc = document.createElement('div');
    acc.style.fontSize = '11px';
    acc.style.color = '#4B5563';
    acc.style.marginBottom = '8px';
    acc.textContent = `GPS accuracy: ±${Math.round(accuracyMeters)} m`;
    wrap.appendChild(acc);
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'Center High-Zoom (16x)';
  btn.style.background = '#2563eb';
  btn.style.color = '#ffffff';
  btn.style.border = 'none';
  btn.style.borderRadius = '6px';
  btn.style.padding = '5px 10px';
  btn.style.fontSize = '11px';
  btn.style.fontWeight = '700';
  btn.style.cursor = 'pointer';
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onRecenter();
  });
  wrap.appendChild(btn);

  return wrap;
};

export const DirectoryLeafletMap: React.FC<DirectoryLeafletMapProps> = ({
  companies,
  hoveredCompanyId,
  selectedCompanyId,
  onCompanySelect,
  onCompanyHover,
  center,
  zoom,
  userLocation,
  onMyLocationClick,
  onUserLocationFound,
  isLocating = false,
  reducedMotion = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const labelsLayerRef = useRef<L.LayerGroup | null>(null);
  const appliedTileStyle = useRef<TileStyleId>('dark');
  const markersRef = useRef(new Map<string, MapMarker>());
  const highlightedIds = useRef<string[]>([]);
  const callbacks = useRef({ onCompanySelect, onCompanyHover, reducedMotion });
  useEffect(() => {
    callbacks.current = { onCompanySelect, onCompanyHover, reducedMotion };
  }, [onCompanySelect, onCompanyHover, reducedMotion]);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userLocationLayerRef = useRef<L.LayerGroup | null>(null);
  const prevCompaniesCountRef = useRef<number>(companies.length);

  const [tileStyle, setTileStyle] = useState<TileStyleId>('dark');
  const [tileMessage, setTileMessage] = useState<string | null>(null);
  const [currentZoom, setCurrentZoom] = useState<number>(zoom || US_ZOOM);
  const [previewCompanyId, setPreviewCompanyId] = useState<string | null>(null);

  // High-zoom GPS "My Location" state
  const [localLocating, setLocalLocating] = useState<boolean>(false);
  const [localGpsLocation, setLocalGpsLocation] = useState<Location | null>(null);
  const [gpsAccuracyMeters, setGpsAccuracyMeters] = useState<number | null>(null);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);

  const effectiveUserLocation = localGpsLocation || userLocation || null;
  const locatingActive = isLocating || localLocating;

  const validCompanies = useMemo(
    () =>
      companies.filter(
        (c) =>
          c.location &&
          Number.isFinite(Number(c.location.lat)) &&
          Number.isFinite(Number(c.location.lng)) &&
          (Number(c.location.lat) !== 0 || Number(c.location.lng) !== 0)
      ),
    [companies]
  );

  const previewCompany = validCompanies.find(company => company.id === previewCompanyId);
  const items = useMemo(() => buildClusters(validCompanies, currentZoom), [validCompanies, currentZoom]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center?.lat ?? US_CENTER[0], center?.lng ?? US_CENTER[1]],
      zoom: zoom || US_ZOOM,
      minZoom: 3,
      maxZoom: MAP_MAX_ZOOM,
      zoomSnap: 0.25,
      zoomDelta: 1,
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: true,
      worldCopyJump: true,
    });

    tileLayerRef.current = makeTileLayer(appliedTileStyle.current).addTo(map);
    // If the usual basemap keeps failing, switch to OpenTopoMap.
    withTopoFallback(map, tileLayerRef.current, (topo) => {
      tileLayerRef.current = topo;
      appliedTileStyle.current = 'topo';
      labelsLayerRef.current?.remove();
      labelsLayerRef.current = null;
      setTileStyle('topo');
    });

    markersLayerRef.current = L.layerGroup().addTo(map);
    userLocationLayerRef.current = L.layerGroup().addTo(map);

    map.on('zoomend', () => {
      setCurrentZoom(map.getZoom());
    });

    mapRef.current = map;

    let resizeFrame = 0;
    const resizeObserver = new ResizeObserver(([entry]) => {
      cancelAnimationFrame(resizeFrame);
      if (entry.contentRect.width && entry.contentRect.height) {
        resizeFrame = requestAnimationFrame(() => map.invalidateSize({ animate: false, debounceMoveend: true }));
      }
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      cancelAnimationFrame(resizeFrame);
      resizeObserver.disconnect();
      map.remove();
      markersRef.current.clear();
      mapRef.current = null;
      tileLayerRef.current = null;
      labelsLayerRef.current = null;
      markersLayerRef.current = null;
      userLocationLayerRef.current = null;
    };
  }, []);

  // Keep the current basemap visible while the next one downloads.
  useEffect(() => {
    const map = mapRef.current;
    const previousLayer = tileLayerRef.current;
    if (!map || !previousLayer || tileStyle === appliedTileStyle.current) return;

    const nextLayer = makeTileLayer(tileStyle, 0);
    let hasTiles = false;
    let frame = 0;
    let fadeTimer: ReturnType<typeof setTimeout> | undefined;

    const discardPendingLayer = () => {
      map.removeLayer(nextLayer);
      setTileStyle(appliedTileStyle.current);
      setTileMessage('This map style could not load.');
    };
    const loadTimer = setTimeout(discardPendingLayer, 8000);
    const onTileLoad = () => { hasTiles = true; };
    const onLoad = () => {
      clearTimeout(loadTimer);
      if (!hasTiles) {
        discardPendingLayer();
        return;
      }

      frame = requestAnimationFrame(() => {
        const fade = callbacks.current.reducedMotion ? 0 : TILE_FADE_MS;
        const container = nextLayer.getContainer();
        if (container && fade) container.classList.add('scout-basemap-fade');
        nextLayer.setOpacity(1);
        tileLayerRef.current = nextLayer;
        appliedTileStyle.current = tileStyle;
        labelsLayerRef.current?.remove();
        labelsLayerRef.current = makeLabelsLayer(tileStyle)?.addTo(map) ?? null;
        if (fade) fadeTimer = setTimeout(() => map.removeLayer(previousLayer), fade);
        else map.removeLayer(previousLayer);
      });
    };
    nextLayer.on('tileload', onTileLoad);
    nextLayer.once('load', onLoad);
    nextLayer.addTo(map);

    return () => {
      clearTimeout(loadTimer);
      clearTimeout(fadeTimer);
      cancelAnimationFrame(frame);
      nextLayer.off('tileload', onTileLoad);
      nextLayer.off('load', onLoad);
      if (tileLayerRef.current === nextLayer) map.removeLayer(previousLayer);
      else map.removeLayer(nextLayer);
    };
  }, [tileStyle]);

  // Sync external center / zoom updates (e.g., clicking a card or locating user from header)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !center) return;
    if (!Number.isFinite(center.lat) || !Number.isFinite(center.lng)) return;

    const currentCenter = map.getCenter();
    const latDiff = Math.abs(currentCenter.lat - center.lat);
    const lngDiff = Math.abs(currentCenter.lng - center.lng);
    if (latDiff > 0.0005 || lngDiff > 0.0005 || map.getZoom() !== zoom) {
      if (callbacks.current.reducedMotion) map.setView([center.lat, center.lng], zoom, { animate: false });
      else map.flyTo([center.lat, center.lng], zoom, { duration: 1.1 });
    }
  }, [center.lat, center.lng, zoom]);

  // Picking a company in the sidebar: once the map has flown there, open that company's bubble.
  // If it is still inside a cluster at that zoom, the preview card is shown instead.
  const pendingPopupId = useRef<string | null>(null);
  const arrivedRef = useRef(false);
  const tryOpenPending = useCallback((final: boolean) => {
    const id = pendingPopupId.current;
    const map = mapRef.current;
    if (!id || !map || !arrivedRef.current) return;
    const marker = markersRef.current.get(`company:${id}`)?.marker;
    if (marker) {
      pendingPopupId.current = null;
      marker.openPopup();
    } else if (final) {
      pendingPopupId.current = null;
      setPreviewCompanyId(id);
    }
  }, []);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedCompanyId) return;
    const company = validCompanies.find(c => c.id === selectedCompanyId);
    if (!company) return;
    pendingPopupId.current = selectedCompanyId;
    arrivedRef.current = false;
    map.closePopup();
    let timer: number | undefined;
    // Wait for the fly to finish (and the markers to rebuild at the new zoom), then open the bubble.
    const arrive = () => { arrivedRef.current = true; timer = window.setTimeout(() => tryOpenPending(true), 150); };
    const near = map.getCenter().distanceTo(L.latLng(company.location)) < 50 && !(map as any)._animatingZoom;
    if (near) arrive(); else map.once('moveend', arrive);
    return () => { map.off('moveend', arrive); if (timer) clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCompanyId]);
  useEffect(() => { tryOpenPending(false); }, [items, tryOpenPending]);

  // Auto-fit map cleanly when a user narrows filters (e.g., selects a State)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const prevCount = prevCompaniesCountRef.current;
    prevCompaniesCountRef.current = validCompanies.length;

    if (map.getContainer().clientWidth && validCompanies.length > 0 && validCompanies.length !== prevCount && validCompanies.length <= 120) {
      const bounds = L.latLngBounds(
        validCompanies.map((c) => [c.location.lat, c.location.lng] as [number, number])
      );
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [48, 48], maxZoom: 11, animate: !callbacks.current.reducedMotion });
      }
    }
  }, [validCompanies]);

  // Render high-zoom GPS "My Location" teardrop marker pin + accuracy ring
  useEffect(() => {
    const map = mapRef.current;
    const layer = userLocationLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    if (
      effectiveUserLocation &&
      Number.isFinite(effectiveUserLocation.lat) &&
      Number.isFinite(effectiveUserLocation.lng)
    ) {
      const { lat, lng } = effectiveUserLocation;

      // Accuracy radius ring
      const visualRadius = gpsAccuracyMeters
        ? Math.min(Math.max(gpsAccuracyMeters, 25), 500)
        : 65;

      L.circle([lat, lng], {
        radius: visualRadius,
        color: '#3b82f6',
        weight: 1.5,
        opacity: 0.7,
        fillColor: '#3b82f6',
        fillOpacity: 0.14,
      }).addTo(layer);

      // High-visibility custom GPS teardrop marker pin
      const gpsPinIcon = L.divIcon({
        className: 'user-gps-marker-pin',
        html: `
          <div style="position:relative;width:36px;height:46px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 4px 10px rgba(0,0,0,0.65));">
            <svg width="36" height="46" viewBox="0 0 36 46" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M18 2C9.716 2 3 8.716 3 17C3 27.6 18 44 18 44C18 44 33 27.6 33 17C33 8.716 26.284 2 18 2Z" fill="#2563EB" stroke="#FFFFFF" stroke-width="2.5"/>
              <circle cx="18" cy="17" r="6" fill="#FFFFFF"/>
              <circle cx="18" cy="17" r="2.8" fill="#2563EB"/>
            </svg>
          </div>
        `,
        iconSize: [36, 46],
        iconAnchor: [18, 44],
        popupAnchor: [0, -40],
      });

      const marker = L.marker([lat, lng], {
        icon: gpsPinIcon,
        zIndexOffset: 1000,
      });

      marker.bindTooltip('Your GPS Position', { direction: 'top', offset: [0, -38] });
      marker.bindPopup(
        () =>
          createUserLocationPopup(effectiveUserLocation, gpsAccuracyMeters, () => {
            map.flyTo([lat, lng], MY_LOCATION_HIGH_ZOOM, { duration: 0.9, animate: !callbacks.current.reducedMotion });
          }),
        { maxWidth: 250 }
      );
      marker.addTo(layer);
    }
  }, [effectiveUserLocation, gpsAccuracyMeters]);

  // Only add or remove markers whose company or cluster changed.
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    const markers = markersRef.current;
    const activeKeys = new Set<string>();
    for (const item of items) {
      const isCluster = item.type === 'cluster';
      const key = isCluster ? `cluster:${item.id}` : `company:${item.company.id}`;
      const position = isCluster ? L.latLng(item.lat, item.lng) : L.latLng(item.company.location);
      activeKeys.add(key);

      const existing = markers.get(key);
      if (existing) {
        const previous = existing.item;
        existing.item = item;
        if (!existing.marker.getLatLng().equals(position)) existing.marker.setLatLng(position);
        if (previous.type === 'cluster' && isCluster && previous.companies.length !== item.companies.length) {
          existing.marker.setIcon(clusterIcon(item.companies.length));
        }
        if (previous.type === 'single' && !isCluster && previous.company !== item.company && existing.marker.isPopupOpen()) {
          existing.marker.getPopup()?.update();
        }
        continue;
      }

      const marker = L.marker(position, { icon: isCluster ? clusterIcon(item.companies.length) : companyPinIcon });
      const entry: MapMarker = { marker, item };
      if (isCluster) {
        marker.on('click', () => {
          if (entry.item.type !== 'cluster') return;
          const bounds = L.latLngBounds(entry.item.companies.map(company => L.latLng(company.location)));
          map.fitBounds(bounds, {
            padding: [56, 56],
            maxZoom: Math.min(13, map.getZoom() + 3),
            animate: !callbacks.current.reducedMotion,
          });
        });
      } else {
        const readCompany = () => entry.item.type === 'single' ? entry.item.company : item.company;
        marker.bindPopup(
          () => createPopupElement(readCompany(), company => callbacks.current.onCompanySelect(company)),
          { maxWidth: 260 }
        );
        marker.on('click', () => setPreviewCompanyId(item.company.id));
        marker.on('mouseover', () => callbacks.current.onCompanyHover?.(item.company.id));
        marker.on('mouseout', () => callbacks.current.onCompanyHover?.(null));
      }

      markers.set(key, entry);
      marker.addTo(layer);
    }

    for (const [key, { marker }] of markers) {
      if (!activeKeys.has(key)) {
        layer.removeLayer(marker);
        markers.delete(key);
      }
    }
  }, [items]);

  useEffect(() => {
    for (const { marker, item } of markersRef.current.values()) {
      if (item.type === 'single') marker.getElement()?.classList.toggle('is-verified', !!item.company.isVerified);
    }
  }, [items]);

  useEffect(() => {
    const next = [hoveredCompanyId, selectedCompanyId, previewCompany?.id].filter((id): id is string => !!id);
    for (const id of new Set([...highlightedIds.current, ...next])) {
      const marker = markersRef.current.get(`company:${id}`)?.marker;
      if (!marker) continue;
      const highlighted = next.includes(id);
      marker.getElement()?.classList.toggle('is-highlighted', highlighted);
      marker.setZIndexOffset(highlighted ? 500 : 0);
    }
    highlightedIds.current = next;
  }, [items, hoveredCompanyId, selectedCompanyId, previewCompany?.id]);

  const handleZoom = (delta: number) => {
    const map = mapRef.current;
    if (!map) return;
    map.setZoom(map.getZoom() + delta, { animate: !callbacks.current.reducedMotion });
  };

  const handleResetUS = () => {
    const map = mapRef.current;
    if (!map) return;
    map.setView(US_CENTER, US_ZOOM, { animate: !callbacks.current.reducedMotion });
  };

  const handleFitResults = () => {
    const map = mapRef.current;
    if (!map || validCompanies.length === 0) return;
    const bounds = L.latLngBounds(
      validCompanies.map((c) => [c.location.lat, c.location.lng] as [number, number])
    );
    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 12, animate: !callbacks.current.reducedMotion });
    }
  };

  const handleLocateUser = useCallback(() => {
    setLocationMessage(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationMessage('GPS geolocation is not supported by this browser.');
      onMyLocationClick?.();
      return;
    }

    setLocalLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const loc: Location = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setLocalGpsLocation(loc);
        setGpsAccuracyMeters(
          Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null
        );
        setLocalLocating(false);
        onUserLocationFound?.(loc);

        const map = mapRef.current;
        if (map) {
          map.flyTo([loc.lat, loc.lng], MY_LOCATION_HIGH_ZOOM, {
            animate: !callbacks.current.reducedMotion,
            duration: 1.1,
            easeLinearity: 0.25,
          });
        }
      },
      (error) => {
        setLocalLocating(false);
        if (error.code === error.PERMISSION_DENIED) {
          setLocationMessage('Location permission denied. Enable GPS access in your browser settings.');
        } else if (error.code === error.TIMEOUT) {
          setLocationMessage('GPS request timed out. Please try again.');
        } else {
          setLocationMessage('Unable to determine your GPS position right now.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 15000,
      }
    );
  }, [onMyLocationClick, onUserLocationFound]);

  return (
    <div className="relative w-full h-full bg-gray-950 overflow-hidden">
      {/* Interactive Leaflet Map Canvas */}
      <div ref={containerRef} className="w-full h-full z-0" aria-label="Interactive US Surveyor Map" />

      {/* Top-Left Live Map Summary, Style Switcher & Floating Overlay Control Panel */}
      <div className="absolute top-3 left-3 z-[400] flex flex-col items-start gap-2 pointer-events-none max-w-[calc(100%-6.5rem)]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="pointer-events-auto bg-gray-950/92 backdrop-blur-md border border-gray-800 rounded-lg px-3 py-1.5 text-xs text-gray-200 shadow-lg flex items-center gap-2 tabular-nums">
            <MapPinIcon className="w-3.5 h-3.5 text-brand-accent shrink-0" />
            <span className="font-semibold text-white">{validCompanies.length.toLocaleString()}</span>
            <span className="text-gray-400">mapped</span>
          </div>

          <div
            className="pointer-events-auto inline-flex items-center p-0.5 rounded-lg bg-gray-950/92 backdrop-blur-md border border-gray-800 shadow-lg"
            role="group"
            aria-label="Map tile style"
          >
            {TILE_STYLE_ORDER.map((styleId) => (
              <button
                key={styleId}
                type="button"
                aria-pressed={tileStyle === styleId}
                onClick={() => {
                  setTileMessage(null);
                  setTileStyle(styleId);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  tileStyle === styleId
                    ? 'bg-brand-accent text-black'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                {TILE_LAYERS[styleId].label}
              </button>
            ))}
          </div>
        </div>


        {tileMessage && <span className="rounded-md bg-gray-950 px-2 py-1 text-xs text-gray-200" role="status">{tileMessage}</span>}

        {/* Inline GPS feedback banner when browser geolocation reports an issue */}
        {locationMessage && (
          <div
            role="status"
            className="pointer-events-auto max-w-[280px] bg-gray-950/95 border border-amber-500/50 text-amber-200 rounded-lg px-3 py-2 text-xs shadow-lg flex items-start justify-between gap-2"
          >
            <span>{locationMessage}</span>
            <button
              type="button"
              onClick={() => setLocationMessage(null)}
              aria-label="Dismiss location notice"
              className="text-gray-400 hover:text-white shrink-0"
            >
              <XIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Top-Right Zoom, Pan Reset, Fit & High-Zoom My Location Controls */}
      <div className="absolute top-3 right-3 z-[400] flex flex-col items-end gap-1.5">
        <button
          type="button"
          onClick={handleLocateUser}
          disabled={locatingActive}
          aria-label="My Location: center map on current GPS position"
          title="Center map on my current GPS position (high zoom)"
          className="h-9 px-3 rounded-lg btn-gold-3d disabled:opacity-60 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <LocationArrowIcon className={`w-3.5 h-3.5 shrink-0 ${locatingActive ? 'animate-spin' : ''}`} />
          <span>{locatingActive ? 'Locating...' : 'My Location'}</span>
        </button>

        <div className="flex flex-col rounded-lg overflow-hidden border border-gray-700 bg-gray-950/92 backdrop-blur-md shadow-lg">
          <button
            type="button"
            onClick={() => handleZoom(1)}
            aria-label="Zoom in map"
            title="Zoom in"
            className="w-9 h-9 text-white hover:bg-gray-800 font-bold text-base flex items-center justify-center border-b border-gray-800 transition-colors"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            aria-label="Zoom out map"
            title="Zoom out"
            className="w-9 h-9 text-white hover:bg-gray-800 font-bold text-base flex items-center justify-center transition-colors"
          >
            −
          </button>
        </div>

        <button
          type="button"
          onClick={handleFitResults}
          disabled={validCompanies.length === 0}
          aria-label="Fit map to matching surveyors"
          title="Fit matching surveyors"
          className="h-9 px-2.5 rounded-lg bg-gray-950/92 hover:bg-gray-800 border border-gray-700 text-xs font-semibold text-gray-200 shadow-lg transition-colors disabled:opacity-40 whitespace-nowrap"
        >
          Fit
        </button>

        <button
          type="button"
          onClick={handleResetUS}
          aria-label="Reset map view to United States"
          title="Reset to full U.S. view"
          className="h-9 px-2.5 rounded-lg bg-gray-950/92 hover:bg-gray-800 border border-gray-700 text-xs font-semibold text-gray-200 shadow-lg transition-colors whitespace-nowrap"
        >
          U.S.
        </button>
      </div>

      {/* Selected Surveyor Quick-Action Card */}
      {previewCompany && (
        <div className="scout-map-preview absolute bottom-4 left-4 right-4 sm:right-auto sm:w-[340px] z-[400] bg-brand-secondary/95 backdrop-blur-md border border-gray-700 rounded-xl p-4 shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h4 className="text-sm font-bold text-white truncate">{previewCompany.name}</h4>
                {previewCompany.isVerified && (
                  <ShieldCheckIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
              </div>
              <p className="text-xs text-gray-400 mt-0.5 tabular-nums">
                {previewCompany.address.city}, {previewCompany.address.state}
                {' · '}
                {previewCompany.reviewCount > 0 ? (<>
                <span className="text-brand-accent font-semibold">
                  <StarIcon className="w-3 h-3 inline fill-brand-accent text-brand-accent mr-0.5 -mt-0.5" />
                  {previewCompany.rating.toFixed(1)}
                </span>{' '}
                ({previewCompany.reviewCount})
                </>) : 'No reviews yet'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPreviewCompanyId(null)}
              aria-label="Close surveyor preview"
              className="w-7 h-7 rounded-md text-gray-400 hover:text-white hover:bg-gray-800 flex items-center justify-center shrink-0"
            >
              <XIcon className="w-4 h-4" />
            </button>
          </div>

          {previewCompany.services.length > 0 && (
            <p className="text-xs text-gray-300 mt-2 line-clamp-1">
              {previewCompany.services.slice(0, 3).join(' · ')}
            </p>
          )}

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onCompanySelect(previewCompany)}
              className="flex-1 h-9 rounded-lg bg-brand-accent hover:bg-amber-400 text-black text-xs font-bold transition-colors whitespace-nowrap"
            >
              View Full Profile
            </button>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                `${previewCompany.location.lat},${previewCompany.location.lng}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 text-xs font-semibold text-gray-200 inline-flex items-center justify-center transition-colors whitespace-nowrap"
            >
              Directions
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
