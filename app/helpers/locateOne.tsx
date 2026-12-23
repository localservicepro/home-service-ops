import { postAddressLocate } from "../endpoints/address/locate_POST.schema";

// Browser: where one address is on the map, remembered for the session so opening the
// measuring map is instant after the first lookup. Start it early (prefetchLocation) when a
// property is on screen.

type At = { lat: number; lng: number };
const cache = new Map<string, Promise<At | null>>();
const keyOf = (a: string) => a.trim().toLowerCase().replace(/\s+/g, " ");

export function locateOne(address: string): Promise<At | null> {
  const k = keyOf(address);
  if (k.length < 4) return Promise.resolve(null);
  const hit = cache.get(k);
  if (hit) return hit;
  const p = (async () => {
    for (let i = 0; i < 4; i++) {
      const r = await postAddressLocate({ addresses: [address.trim()] }).catch(() => null);
      const at = r?.at[0];
      if (at) return at;
      if (r && !r.pending) return null;
      await new Promise((res) => setTimeout(res, 1500));
    }
    return null;
  })();
  cache.set(k, p);
  // Not found (or offline): let a later open try again.
  p.then((at) => {
    if (!at) cache.delete(k);
  });
  return p;
}

/** Look addresses up in the background, ahead of someone opening the map. */
export function prefetchLocation(...addresses: (string | null | undefined)[]) {
  for (const a of addresses) if (a && a.trim()) void locateOne(a);
}
