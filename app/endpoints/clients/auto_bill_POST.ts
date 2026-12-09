import superjson from "superjson";
import { db } from "../../helpers/db";
import { errorResponse, requireMember } from "../../helpers/tenant";
import { schema, OutputType } from "./auto_bill_POST.schema";

export async function handle(request: Request) {
  try {
    const ctx = await requireMember(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const r = await db
      .updateTable("clients")
      .set({ autoBill: input.autoBill })
      .where("id", "=", input.clientId)
      .where("businessId", "=", ctx.businessId)
      .executeTakeFirst();
    if (!Number(r.numUpdatedRows)) throw new Error("Client not found");
    return new Response(superjson.stringify({ ok: true } satisfies OutputType));
  } catch (error) {
    return errorResponse(error);
  }
}
