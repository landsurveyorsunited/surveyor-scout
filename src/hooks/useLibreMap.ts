import { useCallback, useEffect, useRef, useState } from 'react';
import { loadMapLibre, libreStyle, watchBasemap, type LibreBase } from '../utils/libreMap.ts';

/**
 * A MapLibre map in `containerRef`. `failed` turns true when MapLibre can't start,
 * so the caller can show the Leaflet + OpenTopoMap fallback instead.
 */
export function useLibreMap(containerRef: React.RefObject<HTMLDivElement>, initial: { center: { lat: number; lng: number }; zoom: number }) {
  const mapRef = useRef<any>(null);
  const libRef = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [base, setBaseState] = useState<LibreBase>('satellite');
  const baseRef = useRef<LibreBase>('satellite');
  const [is3D, setIs3D] = useState(false);
  const is3DRef = useRef(false);
  const initialRef = useRef(initial);

  const applyTerrain = useCallback((map: any) => {
    try { map.setTerrain(is3DRef.current ? { source: 'dem', exaggeration: 1.4 } : null); } catch { /* style not ready */ }
  }, []);

  const setBase = useCallback((next: LibreBase) => {
    const map = mapRef.current;
    baseRef.current = next;
    setBaseState(next);
    if (!map) return;
    map.setStyle(libreStyle(next));
    map.once('style.load', () => applyTerrain(map));
  }, [applyTerrain]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let alive = true;
    let unwatch = () => {};
    let ro: ResizeObserver | null = null;
    loadMapLibre().then((lib) => {
      if (!alive || !containerRef.current) return;
      libRef.current = lib;
      const { center, zoom } = initialRef.current;
      const map = new lib.Map({
        container: el, style: libreStyle(baseRef.current), center: [center.lng, center.lat], zoom,
        attributionControl: { compact: true }, maxPitch: 75, dragRotate: true, fadeDuration: 150,
      });
      mapRef.current = map;
      unwatch = watchBasemap(map, () => baseRef.current, () => setBase('topo'));
      map.once('load', () => { if (alive) setReady(true); });
      // A WebGL context that dies right away also counts as "can't start".
      map.on('webglcontextlost', () => alive && setFailed(true));
      ro = new ResizeObserver(() => map.resize());
      ro.observe(el);
    }).catch((e) => { console.warn('MapLibre unavailable, using OpenTopoMap:', e?.message || e); if (alive) setFailed(true); });
    return () => {
      alive = false;
      unwatch();
      ro?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, [containerRef, setBase]);

  const toggle3D = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    is3DRef.current = !is3DRef.current;
    setIs3D(is3DRef.current);
    applyTerrain(map);
    map.easeTo(is3DRef.current ? { pitch: 60, bearing: -20, duration: 900 } : { pitch: 0, bearing: 0, duration: 700 });
  }, [applyTerrain]);

  const zoomBy = useCallback((d: number) => { const m = mapRef.current; if (m) m.easeTo({ zoom: m.getZoom() + d, duration: 300 }); }, []);

  const fitTo = useCallback((points: { lat: number; lng: number }[], maxZoom = 12) => {
    const map = mapRef.current, lib = libRef.current;
    const ok = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (!map || !lib || !ok.length) return;
    if (ok.length === 1) { map.flyTo({ center: [ok[0].lng, ok[0].lat], zoom: Math.max(map.getZoom(), 10) }); return; }
    const b = new lib.LngLatBounds();
    ok.forEach((p) => b.extend([p.lng, p.lat]));
    map.fitBounds(b, { padding: 60, maxZoom, duration: 800 });
  }, []);

  return { mapRef, libRef, ready, failed, base, setBase, is3D, toggle3D, zoomBy, fitTo };
}
