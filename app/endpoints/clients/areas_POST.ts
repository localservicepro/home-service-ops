import superjson from "superjson";
import { db } from "../../helpers/db";
import type { Json } from "../../helpers/schema";
import { cleanArea, readAreas } from "../../helpers/areaShared";
import { errorResponse, requireMember } from "../../helpers/tenant";
import { schema, type OutputType } from "./areas_POST.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const out = await db.transaction().execute(async (trx) => {
      const c = await trx
        .selectFrom("clients")
        .select(["id", "areas"])
        .where("id", "=", input.clientId)
        .where("businessId", "=", ctx.businessId)
        .forUpdate()
        .executeTakeFirst();
      if (!c) throw new Error("Client not found");
      let areas = readAreas(c.areas);
      let saved;
      if (input.action === "save") {
        saved = cleanArea(input.area);
        if (!saved.shapes.length) throw new Error("Trace at least one area with three or more corners.");
        areas = areas.some((a) => a.id === saved!.id) ? areas.map((a) => (a.id === saved!.id ? saved! : a)) : [...areas, saved];
        if (areas.length > 50) throw new Error("That's the most areas one client can have. Remove an old one first.");
      } else {
        areas = areas.filter((a) => a.id !== input.areaId);
      }
      await trx.updateTable("clients").set({ areas: areas as unknown as Json }).where("id", "=", c.id).execute();
      return { areas, saved } satisfies OutputType;
    });
    return new Response(superjson.stringify(out));
  } catch (error) {
    return errorResponse(error);
  }
}
