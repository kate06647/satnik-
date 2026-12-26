import { bad, json, requireViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { loadState } from "@/lib/wardrobe";
import { newId, parseCategory } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await requireViewer(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  const cat = parseCategory(body, newId("custom"));
  if (!cat) return bad("Zadej název kategorie.");
  const state = await loadState();
  if (state.customCats.length >= 40) return bad("Vlastních kategorií už je dost.");
  await sql("insert into custom_cats (id, payload) values ($1, $2::jsonb)", [cat.id, JSON.stringify(cat)]);
  return json(await loadState());
}
