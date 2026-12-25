import { bad, json, requireViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { loadState } from "@/lib/wardrobe";
import { isSafeId } from "@/lib/validate";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, ctx: Ctx) {
  const denied = await requireViewer(request);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!isSafeId(id)) return bad("Tuhle kategorii neznám.");
  await sql("delete from custom_cats where id = $1", [id]);
  return json(await loadState());
}
