import { bad, json, requireViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { loadState } from "@/lib/wardrobe";
import { newId, parseOutfit } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await requireViewer(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  const outfit = parseOutfit(body, newId("outfit"));
  if (!outfit) return bad("Přidej aspoň jeden kus.");
  const state = await loadState();
  const known = new Set(state.items.map((item) => item.id));
  if (outfit.items.some((id) => !known.has(id))) return bad("Některý kus už ve šatníku není.");
  if (state.outfits.length >= 200) return bad("Outfitů už je opravdu hodně.");
  await sql("insert into outfits (id, payload) values ($1, $2::jsonb)", [outfit.id, JSON.stringify(outfit)]);
  return json(await loadState());
}
