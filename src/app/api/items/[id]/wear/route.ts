import { bad, json, requireViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { findCatalogItem, loadState } from "@/lib/wardrobe";
import { isSafeId, parseItem } from "@/lib/validate";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: Request, ctx: Ctx) {
  const denied = await requireViewer(request);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!isSafeId(id)) return bad("Tenhle kousek neznám.");
  const state = await loadState();
  const existing = state.items.find((item) => item.id === id);
  if (!existing) return bad("Tenhle kousek ve šatníku není.", 404);
  const next = { ...existing, wornCount: (existing.wornCount || 0) + 1 };
  if (findCatalogItem(id)) {
    await sql(
      `insert into catalog_overlays (id, payload, updated_at) values ($1, $2::jsonb, now())
       on conflict (id) do update set payload = excluded.payload, updated_at = now()`,
      [id, JSON.stringify(next)],
    );
  } else {
    const parsed = parseItem(next);
    if (!parsed) return bad("Nošení se nepodařilo zapsat.", 500);
    await sql("update user_items set payload = $2::jsonb where id = $1", [id, JSON.stringify(parsed)]);
  }
  return json(await loadState());
}
