import React, { useEffect, useRef, useState } from 'react';
import { libreStyle } from '../../utils/libreMap.ts';
import { sameTarget } from '../../utils/globeTarget.js';

/**
 * A half globe rising from the bottom of a band, like a horizon. It turns toward what's being typed,
 * and flies down to a place once one is chosen.
 *
 * How the "half" works: the map canvas is twice the band's height and the band clips its lower half,
 * so the globe's centre sits on the band's bottom edge. When flying to a place, bottom padding equal to
 * the band's height moves the map centre up into the middle of the visible band.
 *
 * Uses MapLibre 5 (globe projection), loaded only here so the app's other MapLibre 4 maps are untouched.
 * No WebGL / library fails to load → a CSS globe with the place label.
 */
export interface GlobeTarget { lat: number; lng: number; zoom: number; label: string; precision?: string }
export interface GlobePin { id: string; lat: number; lng: number; label: string }

interface Props {
  target: GlobeTarget | null;   // a place that was chosen → fly there
  preview: GlobeTarget | null;  // what's being typed → turn toward it
  pins?: GlobePin[];
  selectedId?: string | null;
  onPinSelect?: (id: string) => void;
  compact?: boolean;
  /** Called with the target when a flight lands, and with null whenever the globe sets off elsewhere. */
  onArrive?: (target: GlobeTarget | null) => void;
  /** Overlay shown inside the band (e.g. the area card). */
  children?: React.ReactNode;
}

const MAPLIBRE5 = 'https://esm.sh/maplibre-gl@5.24.2';
const MAPLIBRE5_CSS = 'https://unpkg.com/maplibre-gl@5.24.2/dist/maplibre-gl.css';
const HOME = { lng: -97, lat: 12 }; // dome faces North America
const SPIN_DEG_PER_S = 0.8; // subtle idle rotation
const SPIN_RESUME_MS = 4000; // after someone drags or scrolls the globe

let libPromise: Promise<any> | null = null;
function loadMapLibre5(): Promise<any> {
  if (libPromise) return libPromise;
  libPromise = (async () => {
    const probe = document.createElement('canvas');
    if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('WebGL is not available');
    if (!document.getElementById('maplibre5-css')) {
      const link = document.createElement('link');
      link.id = 'maplibre5-css'; link.rel = 'stylesheet'; link.href = MAPLIBRE5_CSS;
      document.head.appendChild(link);
    }
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Globe took too long to load')), 15000));
    const mod: any = await Promise.race([import(/* @vite-ignore */ MAPLIBRE5), timeout]);
    return mod.default || mod;
  })().catch((e) => { libPromise = null; throw e; });
  return libPromise;
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Zoom at which the globe's radius is ~78% of the band height, so the whole dome, top included, sits
 * below the band's faded top edge. MapLibre's globe grows by 1/cos(centre latitude) at a fixed zoom,
 * so that factor is taken back out, or the dome would outgrow the band when it faces a northern state.
 */
const domeZoom = (bandH: number, lat = HOME.lat) =>
  Math.log2((Math.PI * 2 * bandH * 0.78 * Math.cos((Math.min(80, Math.abs(lat)) * Math.PI) / 180)) / 512);

function globeStyle() {
  const style = libreStyle('satellite');
  delete style.sources.dem; // no terrain on the globe
  for (const l of style.layers) if (l.id === 'labels') l.minzoom = 4;
  return {
    ...style,
    projection: { type: 'globe' },
    sky: {
      'sky-color': '#0b1220', 'horizon-color': '#1e3a5f', 'fog-color': '#0b1220',
      'sky-horizon-blend': 0.6, 'horizon-fog-blend': 0.6, 'fog-ground-blend': 0.9,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0],
    },
  };
}

function pinElement(label: string, tentative: boolean) {
  const el = document.createElement('div');
  el.className = `globe-pin${tentative ? ' globe-pin--tentative' : ''}`;
  el.innerHTML = '<span class="globe-pin__dot" aria-hidden="true"></span><span class="globe-pin__label"></span>';
  (el.querySelector('.globe-pin__label') as HTMLElement).textContent = label;
  return el;
}

export const HalfGlobe: React.FC<Props> = ({ target, preview, pins = [], selectedId, onPinSelect, compact, onArrive, children }) => {
  const bandRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const libRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const lastAim = useRef<GlobeTarget | null>(null);
  const spinPausedUntil = useRef(0);
  const visible = useRef(false);
  const aimRef = useRef<(mode?: 'auto' | 'refit' | 'home') => void>(() => {});
  const onPinSelectRef = useRef(onPinSelect);
  const onArriveRef = useRef(onArrive);
  onArriveRef.current = onArrive;
  const flightSeq = useRef(0);
  const refitAfterMove = useRef(false);
  onPinSelectRef.current = onPinSelect;
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState('');

  // Only load the library once the band is close to the screen.
  useEffect(() => {
    const el = bandRef.current;
    if (!el) return;
    if (!('IntersectionObserver' in window)) { setNear(true); visible.current = true; return; }
    const io = new IntersectionObserver(([e]) => { visible.current = e.isIntersecting; if (e.isIntersecting) setNear(true); }, { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Create the map.
  useEffect(() => {
    if (!near || mapRef.current || failed) return;
    let cancelled = false;
    loadMapLibre5().then((maplibre) => {
      if (cancelled || !canvasRef.current || !bandRef.current) return;
      libRef.current = maplibre;
      const bandH = bandRef.current.clientHeight;
      const map = new maplibre.Map({
        container: canvasRef.current,
        style: globeStyle(),
        center: [HOME.lng, HOME.lat],
        zoom: domeZoom(bandH, HOME.lat),
        attributionControl: { compact: true },
        cooperativeGestures: true, // one finger / plain wheel scrolls the page
        dragRotate: false, pitchWithRotate: false, touchPitch: false,
        renderWorldCopies: false,
        fadeDuration: 0,
      });
      mapRef.current = map;
      // Someone handling the globe pauses the idle spin; it resumes a few seconds after they let go.
      const pauseSpin = () => { spinPausedUntil.current = performance.now() + SPIN_RESUME_MS; };
      map.on('mousedown', pauseSpin); map.on('touchstart', pauseSpin); map.on('wheel', pauseSpin);
      map.on('dragstart', () => { spinPausedUntil.current = Infinity; });
      map.on('dragend', pauseSpin);
      map.on('error', (e: any) => { if (!map.loaded() && /webgl|context/i.test(String(e?.error?.message || ''))) setFailed('3D view unavailable'); });
      map.on('load', () => {
        if (cancelled) return;
        map.addSource('firms', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        map.addLayer({ id: 'firms', type: 'circle', source: 'firms', paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 3, 10, 7],
          'circle-color': '#ff9900', 'circle-stroke-color': '#111827', 'circle-stroke-width': 1.5,
        } });
        map.on('click', 'firms', (e: any) => { const id = e.features?.[0]?.properties?.id; if (id) onPinSelectRef.current?.(String(id)); });
        map.on('mouseenter', 'firms', () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', 'firms', () => { map.getCanvas().style.cursor = ''; });
        setReady(true);
        (window as any).websim?.screenshotReady?.();
      });
    }).catch((e) => { if (!cancelled) setFailed(e?.message || 'Globe unavailable'); });
    return () => { cancelled = true; };
  }, [near, failed]);

  useEffect(() => () => { markerRef.current?.remove(); mapRef.current?.remove(); mapRef.current = null; }, []);

  // While the band is on the page, phones lift the floating corner buttons above it (see styles.css).
  useEffect(() => {
    const root = document.documentElement, el = bandRef.current;
    root.classList.add('scout-globe-band');
    const set = () => root.style.setProperty('--globe-band-h', `${el?.clientHeight || 0}px`);
    set();
    const ro = 'ResizeObserver' in window && el ? new ResizeObserver(set) : null;
    if (ro && el) ro.observe(el);
    return () => { ro?.disconnect(); root.classList.remove('scout-globe-band'); root.style.removeProperty('--globe-band-h'); };
  }, []);

  // Keep the canvas sized to the band (height changes between idle and compact, and with breakpoints).
  useEffect(() => {
    const el = bandRef.current;
    if (!el || !('ResizeObserver' in window)) return;
    // Mid-flight (the band shrinks as results arrive), let the flight finish and refit afterwards.
    const ro = new ResizeObserver(() => {
      const m = mapRef.current;
      if (!m) return;
      m.resize();
      if (m.isMoving()) { refitAfterMove.current = true; return; }
      aimRef.current(lastAim.current ? 'refit' : 'home');
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready]);

  // Subtle idle spin for as long as no place is chosen (and the band is on screen and motion is welcome).
  // Each frame also drifts the tilt back to the home latitude and keeps the dome's size, so a globe that
  // was dragged north settles back without its top leaving the band.
  useEffect(() => {
    if (!ready || reducedMotion()) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const map = mapRef.current, band = bandRef.current;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const idle = !lastAim.current && now >= spinPausedUntil.current && visible.current && !document.hidden;
      if (map && band && idle && !map.isMoving()) {
        const c = map.getCenter();
        const lat = c.lat + (HOME.lat - c.lat) * Math.min(1, dt * 0.8);
        // Earth turns west→east, so the surface drifts left→right: the camera moves west.
        map.jumpTo({ center: [c.lng - dt * SPIN_DEG_PER_S, lat], zoom: domeZoom(band.clientHeight, lat) });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready]);

  // Point the globe: chosen place (fly in), typed preview (turn toward), or nothing (home dome).
  const aim = (mode: 'auto' | 'refit' | 'home' = 'auto') => {
    const map = mapRef.current, band = bandRef.current, maplibre = libRef.current;
    if (!map || !band || !maplibre) return;
    const bandH = band.clientHeight;
    const goal = mode === 'home' ? null : target || preview;
    const isTarget = !!target && goal === target;
    if (mode === 'auto' && goal && sameTarget(goal, lastAim.current)) return;
    lastAim.current = goal;
    const seq = ++flightSeq.current;
    if (mode !== 'refit') onArriveRef.current?.(null);
    const landed = () => {
      if (seq !== flightSeq.current) return;
      if (refitAfterMove.current) { refitAfterMove.current = false; aimRef.current(lastAim.current ? 'refit' : 'home'); return; }
      if (isTarget) onArriveRef.current?.(goal);
    };

    markerRef.current?.remove(); markerRef.current = null;
    if (goal) {
      markerRef.current = new maplibre.Marker({ element: pinElement(goal.label, !isTarget), anchor: 'bottom' }).setLngLat([goal.lng, goal.lat]).addTo(map);
    }

    const instant = mode === 'refit';
    // A whole state is shown on the dome (turned to face it) so the globe stays whole; precise places fly in.
    if (isTarget && goal!.precision !== 'state') {
      const from = map.getCenter();
      const dist = Math.hypot(from.lng - goal!.lng, from.lat - goal!.lat);
      map.flyTo({
        center: [goal!.lng, goal!.lat], zoom: goal!.zoom, padding: { top: 0, left: 0, right: 0, bottom: bandH },
        duration: instant ? 0 : Math.min(4000, 2500 + dist * 15), curve: 1.5,
      });
      map.once('moveend', landed);
    } else if (goal) {
      // Turn the dome so the state sits in its upper middle, with the whole globe still in the band.
      const lat = Math.max(-60, goal.lat - 24);
      map.easeTo({ center: [goal.lng, lat], zoom: domeZoom(bandH, lat), padding: { top: 0, left: 0, right: 0, bottom: 0 }, duration: instant ? 0 : isTarget ? 1600 : 1200 });
      map.once('moveend', landed);
    } else {
      // Back to the dome, keeping whatever longitude it had spun to, so the spin carries on from there.
      map.flyTo({ center: [map.getCenter().lng, HOME.lat], zoom: domeZoom(bandH, HOME.lat), padding: { top: 0, left: 0, right: 0, bottom: 0 }, duration: instant ? 0 : 2000 });
      map.once('moveend', landed);
    }
  };

  aimRef.current = aim;
  useEffect(() => { if (ready) aim(); }, [ready, target, preview]);

  // Firm dots for the current results.
  useEffect(() => {
    const src = mapRef.current?.getSource?.('firms');
    if (!ready || !src) return;
    src.setData({ type: 'FeatureCollection', features: pins.map((p) => ({ type: 'Feature', properties: { id: p.id, label: p.label }, geometry: { type: 'Point', coordinates: [p.lng, p.lat] } })) });
  }, [ready, pins]);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map?.getLayer('firms')) return;
    const sel = selectedId || '';
    map.setPaintProperty('firms', 'circle-color', ['case', ['==', ['get', 'id'], sel], '#ffffff', '#ff9900']);
    map.setPaintProperty('firms', 'circle-stroke-color', ['case', ['==', ['get', 'id'], sel], '#ff9900', '#111827']);
  }, [ready, selectedId]);

  const shown = target || preview;
  // Phones keep 220px with results showing: the area card needs room below the pin.
  // Before results, tall desktop screens let the band take the free space below the search form (capped).
  const height = compact ? 'h-[220px] lg:h-[260px]' : 'h-[220px] md:h-[300px] lg:h-[clamp(360px,calc(100dvh-26rem),720px)]';
  return (
    <div ref={bandRef} className={`relative w-full overflow-hidden transition-[height] duration-500 ease-out motion-reduce:transition-none ${height}`}
      role="region" aria-label={shown ? `Globe showing ${shown.label}` : 'Globe'}>
      <div className="half-globe absolute inset-0">
      {failed ? (
        <div className="absolute inset-0" aria-hidden="true">
          <div className="half-globe__css-dome" />
          {shown && <div className="absolute inset-x-0 top-1/3 flex justify-center"><div className="globe-pin"><span className="globe-pin__dot" /><span className="globe-pin__label">{shown.label}</span></div></div>}
        </div>
      ) : (
        <div ref={canvasRef} className="absolute inset-x-0 top-0 h-[200%]" />
      )}
      </div>
      {children}
    </div>
  );
};

export default HalfGlobe;
