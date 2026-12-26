import { bad, json, requireViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { findCatalogItem, loadState } from "@/lib/wardrobe";
import { isSafeId, parseItem } from "@/lib/validate";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, ctx: Ctx) {
  const denied = await requireViewer(request);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!isSafeId(id)) return bad("Tenhle kousek neznám.");
  const body = await request.json().catch(() => null);
  const catalog = findCatalogItem(id);
  if (catalog) {
    const current = await loadState();
    const existing = current.items.find((item) => item.id === id);
    if (!existing) return bad("Tenhle kousek ve šatníku není.", 404);
    const next = parseItem({ ...existing, ...(body as object), id, source: "catalog", sample: catalog.sample });
    if (!next) return bad("Změny se nepodařilo uložit.");
    await sql(
      `insert into catalog_overlays (id, payload, updated_at) values ($1, $2::jsonb, now())
       on conflict (id) do update set payload = excluded.payload, updated_at = now()`,
      [id, JSON.stringify({ ...next, wornCount: existing.wornCount })],
    );
    return json(await loadState());
  }
  const rows = await sql<{ payload: unknown }>("select payload from user_items where id = $1", [id]);
  if (!rows[0]) return bad("Tenhle kousek ve šatníku není.", 404);
  const existing = parseItem({ ...(rows[0].payload as object), source: "user" });
  if (!existing) return bad("Tenhle kousek se nepodařilo načíst.", 500);
  const next = parseItem({ ...existing, ...(body as object), id, source: "user", sample: false });
  if (!next) return bad("Změny se nepodařilo uložit.");
  await sql("update user_items set payload = $2::jsonb where id = $1", [
    id,
    JSON.stringify({ ...next, wornCount: existing.wornCount }),
  ]);
  return json(await loadState());
}

export async function DELETE(request: Request, ctx: Ctx) {
  const denied = await requireViewer(request);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!isSafeId(id)) return bad("Tenhle kousek neznám.");
  if (findCatalogItem(id)) {
    await sql("insert into hidden_catalog_ids (id) values ($1) on conflict (id) do nothing", [id]);
    await sql("delete from catalog_overlays where id = $1", [id]);
  } else {
    await sql("delete from user_items where id = $1", [id]);
  }
  const outfits = await sql<{ id: string; payload: { items?: string[] } }>("select id, payload from outfits");
  for (const outfit of outfits) {
    const items = (outfit.payload.items ?? []).filter((itemId) => itemId !== id);
    if (items.length !== (outfit.payload.items ?? []).length) {
      if (!items.length) await sql("delete from outfits where id = $1", [outfit.id]);
      else await sql("update outfits set payload = $2::jsonb where id = $1", [outfit.id, JSON.stringify({ ...outfit.payload, items })]);
    }
  }
  return json(await loadState());
}
