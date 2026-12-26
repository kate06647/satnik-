import { bad, json, requireViewer } from "@/lib/auth";
import { sql } from "@/lib/db";
import { loadState } from "@/lib/wardrobe";
import { newId, parseItem } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = await requireViewer(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  const item = parseItem(body, newId("item"));
  if (!item) return bad("Zkontroluj prosím název a fotku.");
  const count = await sql<{ n: string }>("select count(*)::text as n from user_items");
  if (Number(count[0]?.n ?? 0) >= 400) return bad("Ve šatníku už je hodně kousků přidaných z telefonu.");
  const saved = { ...item, source: "user" as const, sample: false, wornCount: 0 };
  await sql("insert into user_items (id, payload) values ($1, $2::jsonb)", [saved.id, JSON.stringify(saved)]);
  return json(await loadState());
}
