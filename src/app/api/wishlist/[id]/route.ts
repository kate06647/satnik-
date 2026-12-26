import { bad, json, requireViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { loadState } from "@/lib/wardrobe";
import { isSafeId, parseWish } from "@/lib/validate";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const denied = await requireViewer(request);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!isSafeId(id)) return bad("Tuhle položku neznám.");
  const rows = await sql<{ payload: unknown }>("select payload from wishlist where id = $1", [id]);
  if (!rows[0]) return bad("Tuhle položku neznám.", 404);
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const next = parseWish({ ...(rows[0].payload as object), ...body, id });
  if (!next) return bad("Změnu se nepodařilo uložit.");
  await sql("update wishlist set payload = $2::jsonb where id = $1", [id, JSON.stringify(next)]);
  return json(await loadState());
}

export async function DELETE(request: Request, ctx: Ctx) {
  const denied = await requireViewer(request);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!isSafeId(id)) return bad("Tuhle položku neznám.");
  await sql("delete from wishlist where id = $1", [id]);
  return json(await loadState());
}
