import { bad, json, requireViewer } from "@/lib/auth";
import { loadState } from "@/lib/wardrobe";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await requireViewer(request);
  if (denied) return denied;
  try {
    return json(await loadState());
  } catch {
    return bad("Šatník se teď nepodařilo načíst.", 500);
  }
}
