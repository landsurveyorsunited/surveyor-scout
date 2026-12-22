/**
 * MapLibre GL helpers shared by the Jobs and Events maps.
 * Raster basemaps (no API key): Esri satellite + labels, Esri dark street map, OpenTopoMap.
 * If a basemap's tiles keep failing, the map swaps itself to OpenTopoMap; if MapLibre
 * can't start at all (no WebGL, CDN blocked), callers fall back to the Leaflet topo map.
 */
export type LibreBase = 'satellite' | 'roadmap' | 'topo';

const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const ESRI_ATTR = 'Tiles &copy; Esri, Maxar, Earthstar Geographics, USDA, USGS, GIS User Community';
const TOPO_ATTR = 'Map data &copy; OpenStreetMap contributors, SRTM · Style &copy; OpenTopoMap (CC-BY-SA)';
// Free elevation tiles (Mapzen terrarium on AWS Open Data) for the 3D view.
const DEM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';

const raster = (tiles: string[], attribution: string, maxzoom = 19) => ({ type: 'raster', tiles, tileSize: 256, attribution, maxzoom });

export function libreStyle(base: LibreBase): any {
  const sources: Record<string, any> = {
    dem: { type: 'raster-dem', tiles: [DEM_URL], tileSize: 256, encoding: 'terrarium', maxzoom: 14 },
  };
  const layers: any[] = [{ id: 'bg', type: 'background', paint: { 'background-color': '#111827' } }];
  if (base === 'satellite') {
    sources.base = raster([`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`], ESRI_ATTR);
    sources.labels = raster([`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`], '', 19);
    layers.push({ id: 'base', type: 'raster', source: 'base' }, { id: 'labels', type: 'raster', source: 'labels' });
  } else if (base === 'roadmap') {
    sources.base = raster([`${ESRI}/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`], ESRI_ATTR, 16);
    sources.labels = raster([`${ESRI}/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`], '', 16);
    layers.push({ id: 'base', type: 'raster', source: 'base' }, { id: 'labels', type: 'raster', source: 'labels' });
  } else {
    sources.base = raster(['a', 'b', 'c'].map((s) => `https://${s}.tile.opentopomap.org/{z}/{x}/{y}.png`), TOPO_ATTR, 17);
    layers.push({ id: 'base', type: 'raster', source: 'base' });
  }
  return { version: 8, sources, layers };
}

let libPromise: Promise<any> | null = null;
/** Loads maplibre-gl (and its CSS) once. Rejects when WebGL is unavailable or the library can't load. */
export function loadMapLibre(): Promise<any> {
  if (libPromise) return libPromise;
  libPromise = (async () => {
    const probe = document.createElement('canvas');
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('WebGL is not available');
    if (!document.getElementById('maplibre-css')) {
      const link = document.createElement('link');
      link.id = 'maplibre-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css';
      document.head.appendChild(link);
    }
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('MapLibre took too long to load')), 15000));
    const mod: any = await Promise.race([import('maplibre-gl'), timeout]);
    return mod.default || mod;
  })().catch((e) => { libPromise = null; throw e; });
  return libPromise;
}

/**
 * Swaps the basemap to OpenTopoMap when its tiles keep failing
 * (several errors before any tile loads, or most tiles failing).
 */
export function watchBasemap(map: any, getBase: () => LibreBase, swapToTopo: () => void): () => void {
  let errors = 0, loads = 0;
  const reset = () => { errors = 0; loads = 0; };
  const onError = (e: any) => {
    if (getBase() === 'topo' || (e?.sourceId !== 'base' && e?.sourceId !== 'labels')) return;
    errors++;
    if ((loads === 0 && errors >= 4) || (errors >= 10 && errors > loads * 2)) { reset(); swapToTopo(); }
  };
  const onData = (e: any) => { if (e?.sourceId === 'base' && e?.tile) loads++; };
  map.on('error', onError);
  map.on('sourcedata', onData);
  map.on('style.load', reset);
  return () => { map.off('error', onError); map.off('sourcedata', onData); map.off('style.load', reset); };
}

/** Text that is safe to put into marker/popup HTML. */
export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
