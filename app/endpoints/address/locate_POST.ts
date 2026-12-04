import superjson from "superjson";
import { ANY_MEMBER, errorResponse, requireMember } from "../../helpers/tenant";
import { addressKey, isSlowGeocoder, locate } from "../../helpers/geocode";
import { schema, type OutputType } from "./locate_POST.schema";

export async function handle(request: Request) {
  try {
    await requireMember(request, ANY_MEMBER, { allowExpired: true });
    const { addresses } = schema.parse(superjson.parse(await request.text()));
    const found = await locate(addresses, isSlowGeocoder() ? 4000 : 6000);
    const out: OutputType = {
      at: addresses.map((a) => {
        const p = found.at.get(addressKey(a));
        return p ? { lat: p.lat, lng: p.lng } : null;
      }),
      pending: found.pending,
    };
    return new Response(superjson.stringify(out));
  } catch (error) {
    return errorResponse(error);
  }
}
