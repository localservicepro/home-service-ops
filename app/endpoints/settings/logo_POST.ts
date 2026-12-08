import superjson from "superjson";
import { nanoid } from "nanoid";
import { upload } from "../../helpers/storage";
import { errorResponse, requireMember } from "../../helpers/tenant";
import { schema, OutputType } from "./logo_POST.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const ext = input.contentType.split("/")[1].replace("jpeg", "jpg");
    const res = await upload({
      visibility: "public",
      filename: `brand/${ctx.businessId}/logo-${nanoid(12)}.${ext}`,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
    });
    if (!res.ok) throw new Error(res.error.message);
    return new Response(superjson.stringify({ presignedUrl: res.presignedUrl, url: res.url } satisfies OutputType));
  } catch (error) {
    return errorResponse(error);
  }
}
