import L from 'leaflet';

/** OpenTopoMap: the free basemap every map falls back to when its usual tiles or Google Maps won't load. */
export const TOPO_URL = 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png';
export const TOPO_ATTRIBUTION = 'Map data &copy; OpenStreetMap contributors, SRTM · Style &copy; OpenTopoMap (CC-BY-SA)';
export const TOPO_MAX_ZOOM = 17;

export const makeTopoLayer = (options: L.TileLayerOptions = {}) =>
  L.tileLayer(TOPO_URL, { subdomains: 'abc', attribution: TOPO_ATTRIBUTION, maxNativeZoom: TOPO_MAX_ZOOM, maxZoom: 19, ...options });

/**
 * Watches a tile layer and swaps it for OpenTopoMap once it keeps failing
 * (several tile errors before any tile loads, or most of a screenful failing).
 * Returns a cleanup function. `onSwap` receives the replacement layer.
 */
export function withTopoFallback(map: L.Map, layer: L.TileLayer, onSwap?: (topo: L.TileLayer) => void): () => void {
  if ((layer as any)._url === TOPO_URL) return () => {};
  let errors = 0;
  let loads = 0;
  let swapped = false;
  const swap = () => {
    if (swapped || !map.hasLayer(layer)) return;
    swapped = true;
    const topo = makeTopoLayer({ opacity: layer.options.opacity, className: layer.options.className }).addTo(map);
    map.removeLayer(layer);
    onSwap?.(topo);
  };
  const onError = () => {
    errors++;
    if ((loads === 0 && errors >= 4) || (errors >= 8 && errors > loads * 2)) swap();
  };
  const onLoad = () => { loads++; };
  layer.on('tileerror', onError);
  layer.on('tileload', onLoad);
  return () => {
    layer.off('tileerror', onError);
    layer.off('tileload', onLoad);
  };
}
