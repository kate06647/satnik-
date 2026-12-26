import { bad, json, requireViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { loadState } from "@/lib/wardrobe";
import { newId, parseWish } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await requireViewer(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  const wish = parseWish({ ...(body as object), done: false }, newId("wish"));
  if (!wish) return bad("Zadej prosím název.");
  const state = await loadState();
  if (state.wishlist.length >= 200) return bad("Wishlist už je plný.");
  await sql("insert into wishlist (id, payload) values ($1, $2::jsonb)", [wish.id, JSON.stringify(wish)]);
  return json(await loadState());
}
