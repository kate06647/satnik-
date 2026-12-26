import catalogFile from "../../data/wardrobe.json";
import { sql } from "./db";
import type { AppState, Category, Outfit, WardrobeItem, WishItem } from "./types";
import { parseCategory, parseItem, parseOutfit, parseWish } from "./validate";

type CatalogFile = {
  items: unknown[];
};

function catalogItems(): WardrobeItem[] {
  const file = catalogFile as CatalogFile;
  const items: WardrobeItem[] = [];
  for (const raw of file.items ?? []) {
    const item = parseItem({ ...(raw as object), source: "catalog" });
    if (item) items.push({ ...item, source: "catalog" });
  }
  return items;
}

export async function loadState(): Promise<AppState> {
  const [userRows, overlayRows, hiddenRows, outfitRows, wishRows, catRows] = await Promise.all([
    sql<{ payload: WardrobeItem }>("select payload from user_items order by created_at desc"),
    sql<{ id: string; payload: WardrobeItem }>("select id, payload from catalog_overlays"),
    sql<{ id: string }>("select id from hidden_catalog_ids"),
    sql<{ payload: Outfit }>("select payload from outfits order by created_at desc"),
    sql<{ payload: WishItem }>("select payload from wishlist order by created_at desc"),
    sql<{ payload: Category }>("select payload from custom_cats order by created_at asc"),
  ]);

  const hidden = new Set(hiddenRows.map((r) => r.id));
  const overlays = new Map(overlayRows.map((r) => [r.id, r.payload]));
  const catalog = catalogItems()
    .filter((item) => !hidden.has(item.id))
    .map((item) => {
      const overlay = overlays.get(item.id);
      if (!overlay) return item;
      const parsed = parseItem({ ...item, ...overlay, id: item.id, source: "catalog", sample: item.sample });
      return parsed ? { ...parsed, source: "catalog" as const, sample: item.sample } : item;
    });

  const userItems = userRows
    .map((row) => parseItem({ ...row.payload, source: "user", sample: false }))
    .filter((item): item is WardrobeItem => Boolean(item))
    .map((item) => ({ ...item, source: "user" as const, sample: false }));

  const items = [...userItems, ...catalog];
  return {
    items,
    outfits: outfitRows.map((r) => parseOutfit(r.payload)).filter((o): o is Outfit => Boolean(o)),
    wishlist: wishRows.map((r) => parseWish(r.payload)).filter((w): w is WishItem => Boolean(w)),
    customCats: catRows.map((r) => parseCategory(r.payload)).filter((c): c is Category => Boolean(c)),
    sampleCount: items.filter((i) => i.sample).length,
  };
}

export function findCatalogItem(id: string): WardrobeItem | undefined {
  return catalogItems().find((item) => item.id === id);
}

export async function catalogIds(): Promise<Set<string>> {
  return new Set(catalogItems().map((item) => item.id));
}
