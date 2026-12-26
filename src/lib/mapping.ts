import type { Outfit, WardrobeItem, WishItem } from "./types";

type CategoryPayload = {
  p?: string;
  s?: string[];
  c?: number;
};

export function encodeCategory(item: Pick<WardrobeItem, "parentCat" | "subcats" | "price">): string {
  return JSON.stringify({
    p: item.parentCat || "top",
    s: item.subcats ?? [],
    c: item.price || 0,
  });
}

export function decodeCategory(raw: string | null | undefined): { parentCat: string; subcats: string[]; price: number } {
  const value = (raw ?? "").trim();
  if (!value) return { parentCat: "top", subcats: [], price: 0 };
  if (value.startsWith("{")) {
    try {
      const parsed = JSON.parse(value) as CategoryPayload;
      return {
        parentCat: parsed.p || "top",
        subcats: Array.isArray(parsed.s) ? parsed.s.filter((entry) => typeof entry === "string") : [],
        price: Number(parsed.c) || 0,
      };
    } catch {
      return { parentCat: "top", subcats: [], price: 0 };
    }
  }
  return { parentCat: value, subcats: [], price: 0 };
}

export function isStoragePath(value: string | null | undefined): boolean {
  if (!value) return false;
  if (value.startsWith("/") || value.startsWith("http://") || value.startsWith("https://") || value.startsWith("data:")) {
    return false;
  }
  return value.includes("/");
}

export type WardrobeRow = {
  id: string;
  name: string;
  category: string;
  color: string | null;
  season: string[] | null;
  occasion: string[] | null;
  brand: string | null;
  notes: string | null;
  image_url: string | null;
  wear_count: number | null;
  is_sample: boolean | null;
  created_at: string | null;
};

export type OutfitRow = {
  id: string;
  name: string;
  item_ids: string[] | null;
  created_at: string | null;
};

export type WishlistRow = {
  id: string;
  name: string;
  category: string | null;
  price: string | null;
  url: string | null;
  notes: string | null;
  purchased: boolean | null;
};

export function rowToItem(row: WardrobeRow, photo: string | null): WardrobeItem {
  const decoded = decodeCategory(row.category);
  return {
    id: row.id,
    name: row.name,
    parentCat: decoded.parentCat,
    subcats: decoded.subcats,
    color: row.color,
    seasons: row.season ?? [],
    occasions: row.occasion ?? [],
    store: row.brand ?? "",
    price: decoded.price,
    notes: row.notes ?? "",
    photo,
    imagePath: row.image_url,
    sample: Boolean(row.is_sample),
    wornCount: row.wear_count ?? 0,
    addedAt: row.created_at ?? undefined,
    source: "user",
  };
}

export function rowToOutfit(row: OutfitRow): Outfit {
  return {
    id: row.id,
    name: row.name,
    items: row.item_ids ?? [],
    createdAt: row.created_at ?? new Date().toISOString(),
  };
}

export function rowToWish(row: WishlistRow): WishItem {
  const price = Number(row.price);
  return {
    id: row.id,
    name: row.name,
    catId: row.category || "accessories",
    price: Number.isFinite(price) ? price : 0,
    note: row.notes || row.url || "",
    done: Boolean(row.purchased),
  };
}
