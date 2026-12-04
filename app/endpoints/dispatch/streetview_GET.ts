import superjson from "superjson";
import { ANY_MEMBER, errorResponse, requireMember } from "../../helpers/tenant";
import { env } from "../../helpers/serverEnv";
import { schema } from "./streetview_GET.schema";

// Street View Static API, with the server key. The metadata check is free; the photo is only
// fetched when there's a panorama near the job, turned to face the job from where it was taken.
let off = false; // the key isn't allowed to use Street View: don't keep asking

const none = (why: string, status = 404) => new Response(superjson.stringify({ error: why }), { status });

function bearing(from: { lat: number; lng: number }, to: { lat: number; lng: number }) {
  const r = Math.PI / 180;
  const y = Math.sin((to.lng - from.lng) * r) * Math.cos(to.lat * r);
  const x = Math.cos(from.lat * r) * Math.sin(to.lat * r) - Math.sin(from.lat * r) * Math.cos(to.lat * r) * Math.cos((to.lng - from.lng) * r);
  return Math.round(((Math.atan2(y, x) / r + 360) % 360) * 10) / 10;
}

export async function handle(request: Request) {
  try {
    await requireMember(request, ANY_MEMBER, { allowExpired: true });
    const url = new URL(request.url);
    const at = schema.parse({ lat: Number(url.searchParams.get("lat")), lng: Number(url.searchParams.get("lng")) });
    const key = env("GOOGLE_MAPS_API_KEY")?.trim();
    if (!key || off) return none("Street View isn't set up.");
    const loc = `${at.lat},${at.lng}`;
    const meta = await fetch(`https://maps.googleapis.com/maps/api/streetview/metadata?location=${loc}&source=outdoor&radius=80&key=${encodeURIComponent(key)}`, {
      signal: AbortSignal.timeout(8000),
    })
      .then((r) => r.json() as Promise<{ status?: string; location?: { lat: number; lng: number } }>)
      .catch(() => null);
    if (meta?.status === "REQUEST_DENIED") {
      off = true;
      return none("Street View isn't switched on for the Google key.");
    }
    if (meta?.status !== "OK" || !meta.location) return none("No Street View here.");
    const heading = bearing(meta.location, at);
    const img = await fetch(
      `https://maps.googleapis.com/maps/api/streetview?size=640x360&location=${meta.location.lat},${meta.location.lng}&heading=${heading}&fov=75&pitch=4&source=outdoor&return_error_code=true&key=${encodeURIComponent(key)}`,
      { signal: AbortSignal.timeout(10_000) },
    ).catch(() => null);
    if (!img?.ok) return none("No Street View here.");
    return new Response(await img.arrayBuffer(), {
      headers: { "Content-Type": img.headers.get("Content-Type") || "image/jpeg", "Cache-Control": "private, max-age=86400" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
