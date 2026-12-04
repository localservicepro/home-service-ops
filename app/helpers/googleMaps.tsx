// Google Maps in the browser, for the Dispatch map and Street View.
//
// This uses its own browser key, VITE_GOOGLE_MAPS_BROWSER_KEY, set where the web app is built
// (Vercel). A Maps JavaScript key is public by design: Google sends it with every map load, so it
// must be restricted in Google Cloud to this site's addresses (HTTP referrers) and to the Maps
// JavaScript API only. It is never the server's GOOGLE_MAPS_API_KEY, which stays server-side.
// Without a browser key (or if Google refuses it) the map uses OpenStreetMap instead.

const KEY = ((import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY as string | undefined) ?? "").trim();

let loading: Promise<typeof google.maps | null> | null = null;
let refused = false;
const listeners = new Set<() => void>();

/** Whether Google Maps can be tried: a browser key is set and Google hasn't refused it. */
export const googleMapsAvailable = () => !!KEY && !refused;

/** Called when Google refuses the key (wrong site, API not enabled, billing off). */
export function onGoogleMapsRefused(cb: () => void) {
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

/** Loads the Maps JavaScript API once. null = not available (no key, offline, refused). */
export function loadGoogleMaps(): Promise<typeof google.maps | null> {
  if (!googleMapsAvailable()) return Promise.resolve(null);
  if (loading) return loading;
  loading = new Promise((resolve) => {
    const w = window as unknown as Record<string, unknown>;
    if ((window as { google?: typeof google }).google?.maps?.Map) return resolve(google.maps);
    w.__hsoGoogleMapsReady = () => resolve((window as { google?: typeof google }).google?.maps ?? null);
    // Google calls this when the key is refused, after the map has started drawing.
    w.gm_authFailure = () => {
      refused = true;
      listeners.forEach((f) => f());
    };
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(KEY)}&v=weekly&loading=async&region=AU&language=en-AU&callback=__hsoGoogleMapsReady`;
    s.async = true;
    s.onerror = () => {
      loading = null;
      resolve(null);
    };
    document.head.appendChild(s);
    // Give up after a while on a bad connection; the OpenStreetMap map is used instead.
    setTimeout(() => resolve((window as { google?: typeof google }).google?.maps ?? null), 15_000);
  });
  return loading;
}

/** Google Maps' Street View for a spot, in a new tab (works without any key). */
export const streetViewUrl = (lat: number, lng: number) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
