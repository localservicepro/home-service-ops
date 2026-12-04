import { z } from "zod";
import { apiFetch } from "../../helpers/apiFetch";

// Office and crew: a Street View photo of the front of a job, so the crew know what the place
// looks like before they arrive. The photo is fetched server-side with GOOGLE_MAPS_API_KEY (the
// key never reaches the browser) and comes back as a JPEG, facing the address.
export const schema = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
export type InputType = z.infer<typeof schema>;

/** An object URL for the photo, or null when there's no Street View there (or it isn't set up). */
export const getDispatchStreetView = async (params: InputType, init?: RequestInit): Promise<string | null> => {
  const p = schema.parse(params);
  const result = await apiFetch(`/dispatch/streetview?lat=${p.lat}&lng=${p.lng}`, { method: "GET", ...init });
  if (!result.ok || !(result.headers.get("Content-Type") ?? "").startsWith("image/")) return null;
  return URL.createObjectURL(await result.blob());
};
