import { bad, json, requireViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { loadState } from "@/lib/wardrobe";

export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
  const denied = await requireViewer(request);
  if (denied) return denied;
  const state = await loadState();
  for (const item of state.items.filter((entry) => entry.sample)) {
    await sql("insert into hidden_catalog_ids (id) values ($1) on conflict (id) do nothing", [item.id]);
    await sql("delete from catalog_overlays where id = $1", [item.id]);
  }
  return json(await loadState());
}
