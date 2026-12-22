import { configReady, getMapsKey } from '../services/appConfig.ts';

let scriptLoad: Promise<void> | undefined;

export function loadGoogleMapsScript(apiKey: string): Promise<void> {
  if (scriptLoad) return scriptLoad;
  if (window.google?.maps?.Map || window.google?.maps?.importLibrary) return Promise.resolve();

  scriptLoad = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.id = 'google-maps-script';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places,marker,geometry&v=beta&map_ids=SURVEYOR_SCOUT_MAP,SURVEYOR_SCOUT_JOB_MAP,SURVEYOR_SCOUT_SINGLE_JOB_MAP,SURVEYOR_SCOUT_CANDIDATE_MAP,SURVEYOR_SCOUT_EVENT_MAP`;
    script.async = true;

    const fail = () => {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error('Google Maps could not load.'));
    };
    const timeout = window.setTimeout(fail, 15000);
    script.onerror = fail;
    script.onload = () => {
      window.clearTimeout(timeout);
      if (window.google?.maps?.Map || window.google?.maps?.importLibrary) resolve();
      else fail();
    };
    document.head.appendChild(script);
  }).catch(error => {
    scriptLoad = undefined;
    throw error;
  });

  return scriptLoad;
}

/** Loads Google Maps with the project's key. Every Google map should await this before creating a map. */
export async function ensureGoogleMaps(): Promise<void> {
  await configReady;
  return loadGoogleMapsScript(getMapsKey());
}

/**
 * Turns a place name into coordinates. Uses Google's geocoder when it can load, and falls back
 * to OpenStreetMap's free Nominatim service so the directory search works without Google too.
 */
export async function geocodeAddress(term: string): Promise<{ lat: number; lng: number } | null> {
  const q = term.trim();
  if (!q) return null;
  try {
    await ensureGoogleMaps();
    const geocoder = new window.google.maps.Geocoder();
    const viaGoogle = await new Promise<{ lat: number; lng: number } | null>((resolve) => {
      geocoder.geocode({ address: q, region: 'us' }, (results: any, status: any) => {
        if (status === 'OK' && results?.[0]) {
          resolve({ lat: results[0].geometry.location.lat(), lng: results[0].geometry.location.lng() });
        } else resolve(null);
      });
    });
    if (viaGoogle) return viaGoogle;
  } catch {
    // fall through to OpenStreetMap
  }
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=${encodeURIComponent(q)}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const [hit] = await res.json();
    return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
  } catch {
    return null;
  }
}
