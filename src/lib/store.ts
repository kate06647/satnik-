import catalogFile from "../../data/wardrobe.json";
import {
  decodeCategory,
  encodeCategory,
  isStoragePath,
  rowToItem,
  rowToOutfit,
  rowToWish,
  type OutfitRow,
  type WardrobeRow,
  type WishlistRow,
} from "./mapping";
import { getSupabase, isSupabaseConfigured, PHOTO_BUCKET } from "./supabase";
import type { AppState, Category, WardrobeItem, WishItem } from "./types";

const LOCAL_KEY = "satnik_local_v1";
const CATS_KEY = "satnik_custom_cats_v1";

type CatalogFile = { items: WardrobeItem[] };

function sampleItems(): WardrobeItem[] {
  return ((catalogFile as CatalogFile).items ?? []).map((item) => ({
    ...item,
    imagePath: item.photo,
    sample: true,
    source: "catalog" as const,
  }));
}

function emptyState(): AppState {
  return { items: [], outfits: [], wishlist: [], customCats: [], sampleCount: 0 };
}

function withCounts(state: Omit<AppState, "sampleCount">): AppState {
  return { ...state, sampleCount: state.items.filter((item) => item.sample).length };
}

function readLocal(): AppState {
  if (typeof window === "undefined") {
    return withCounts({ items: sampleItems(), outfits: [], wishlist: [], customCats: [] });
  }
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) {
      const seeded = withCounts({ items: sampleItems(), outfits: [], wishlist: [], customCats: readCats() });
      localStorage.setItem(LOCAL_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as AppState;
    return withCounts({
      items: parsed.items ?? [],
      outfits: parsed.outfits ?? [],
      wishlist: parsed.wishlist ?? [],
      customCats: parsed.customCats ?? readCats(),
    });
  } catch {
    return withCounts({ items: sampleItems(), outfits: [], wishlist: [], customCats: [] });
  }
}

function writeLocal(state: AppState): AppState {
  const next = withCounts(state);
  localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
  localStorage.setItem(CATS_KEY, JSON.stringify(next.customCats));
  return next;
}

function readCats(): Category[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(CATS_KEY) || "[]") as Category[];
  } catch {
    return [];
  }
}

function writeCats(cats: Category[]) {
  localStorage.setItem(CATS_KEY, JSON.stringify(cats));
}

async function currentUserId(): Promise<string> {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase není nastavené.");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Nejdřív se prosím přihlas.");
  return data.user.id;
}

async function signedPhoto(path: string | null): Promise<string | null> {
  if (!path) return null;
  if (!isStoragePath(path)) return path;
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrl(path, 60 * 60);
  if (error) return null;
  return data.signedUrl;
}

async function uploadPhoto(userId: string, photo: string | null | undefined): Promise<string | null> {
  if (!photo) return null;
  if (!photo.startsWith("data:image/")) return photo;
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase není nastavené.");
  const blob = await (await fetch(photo)).blob();
  const filename = `${crypto.randomUUID()}.jpg`;
  const path = `${userId}/${filename}`;
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, {
    contentType: "image/jpeg",
    upsert: false,
  });
  if (error) throw new Error("Fotku se nepodařilo nahrát.");
  return path;
}

async function seedSamples(userId: string) {
  const supabase = getSupabase();
  if (!supabase) return;
  const flag = `satnik_seeded_${userId}`;
  if (localStorage.getItem(flag)) return;
  const { count } = await supabase.from("wardrobe_items").select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) {
    localStorage.setItem(flag, "1");
    return;
  }
  const rows = sampleItems().map((item) => ({
    user_id: userId,
    name: item.name,
    category: encodeCategory(item),
    color: item.color,
    season: item.seasons,
    occasion: item.occasions,
    brand: item.store,
    notes: item.notes,
    image_url: item.photo,
    wear_count: 0,
    is_sample: true,
  }));
  const { error } = await supabase.from("wardrobe_items").insert(rows);
  if (error) throw new Error("Ukázkové kousky se nepodařilo připravit.");
  localStorage.setItem(flag, "1");
}

export async function loadWardrobe(): Promise<AppState> {
  if (!isSupabaseConfigured()) return readLocal();
  const supabase = getSupabase();
  if (!supabase) return readLocal();
  const userId = await currentUserId();
  await seedSamples(userId);

  const [itemsRes, outfitsRes, wishRes] = await Promise.all([
    supabase.from("wardrobe_items").select("*").order("created_at", { ascending: false }),
    supabase.from("outfits").select("*").order("created_at", { ascending: false }),
    supabase.from("wishlist_items").select("*").order("created_at", { ascending: false }),
  ]);
  if (itemsRes.error || outfitsRes.error || wishRes.error) {
    throw new Error("Šatník se teď nepodařilo načíst.");
  }

  const items = await Promise.all(
    ((itemsRes.data ?? []) as WardrobeRow[]).map(async (row) => rowToItem(row, await signedPhoto(row.image_url))),
  );
  return withCounts({
    items,
    outfits: ((outfitsRes.data ?? []) as OutfitRow[]).map(rowToOutfit),
    wishlist: ((wishRes.data ?? []) as WishlistRow[]).map(rowToWish),
    customCats: readCats(),
  });
}

export async function saveItem(payload: Record<string, unknown>, editingId?: string): Promise<AppState> {
  const name = String(payload.name ?? "").trim();
  if (!name) throw new Error("Zadej prosím název.");
  if (!isSupabaseConfigured()) {
    const state = readLocal();
    const item: WardrobeItem = {
      id: editingId || `item_${Date.now()}`,
      name,
      parentCat: String(payload.parentCat || "top"),
      subcats: Array.isArray(payload.subcats) ? (payload.subcats as string[]) : [],
      color: (payload.color as string) || null,
      seasons: Array.isArray(payload.seasons) ? (payload.seasons as string[]) : [],
      occasions: Array.isArray(payload.occasions) ? (payload.occasions as string[]) : [],
      store: String(payload.store ?? ""),
      price: Number(payload.price) || 0,
      notes: String(payload.notes ?? ""),
      photo: (payload.photo as string) || null,
      imagePath: (payload.photo as string) || null,
      sample: false,
      wornCount: editingId ? state.items.find((entry) => entry.id === editingId)?.wornCount ?? 0 : 0,
      addedAt: new Date().toISOString(),
      source: "user",
    };
    const items = editingId
      ? state.items.map((entry) => (entry.id === editingId ? { ...item, sample: entry.sample } : entry))
      : [item, ...state.items];
    return writeLocal({ ...state, items });
  }

  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase není nastavené.");
  const userId = await currentUserId();
  const existing = editingId
    ? ((await supabase.from("wardrobe_items").select("*").eq("id", editingId).maybeSingle()).data as WardrobeRow | null)
    : null;
  const incomingPhoto = (payload.photo as string) || null;
  let imageUrl = existing?.image_url ?? null;
  if (incomingPhoto && incomingPhoto.startsWith("data:image/")) {
    imageUrl = await uploadPhoto(userId, incomingPhoto);
  } else if (incomingPhoto && !incomingPhoto.startsWith("http")) {
    imageUrl = incomingPhoto;
  } else if (!incomingPhoto) {
    imageUrl = existing?.image_url ?? null;
  }

  const row = {
    user_id: userId,
    name,
    category: encodeCategory({
      parentCat: String(payload.parentCat || "top"),
      subcats: Array.isArray(payload.subcats) ? (payload.subcats as string[]) : [],
      price: Number(payload.price) || 0,
    }),
    color: (payload.color as string) || null,
    season: Array.isArray(payload.seasons) ? payload.seasons : [],
    occasion: Array.isArray(payload.occasions) ? payload.occasions : [],
    brand: String(payload.store ?? ""),
    notes: String(payload.notes ?? ""),
    image_url: imageUrl,
    updated_at: new Date().toISOString(),
  };

  const query = editingId
    ? supabase.from("wardrobe_items").update(row).eq("id", editingId)
    : supabase.from("wardrobe_items").insert({ ...row, wear_count: 0, is_sample: false });
  const { error } = await query;
  if (error) throw new Error("Kousek se nepodařilo uložit.");
  return loadWardrobe();
}

export async function deleteItem(id: string): Promise<AppState> {
  if (!isSupabaseConfigured()) {
    const state = readLocal();
    return writeLocal({
      ...state,
      items: state.items.filter((item) => item.id !== id),
      outfits: state.outfits
        .map((outfit) => ({ ...outfit, items: outfit.items.filter((itemId) => itemId !== id) }))
        .filter((outfit) => outfit.items.length > 0),
    });
  }
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase není nastavené.");
  const { data } = await supabase.from("wardrobe_items").select("image_url").eq("id", id).maybeSingle();
  const { error } = await supabase.from("wardrobe_items").delete().eq("id", id);
  if (error) throw new Error("Kousek se nepodařilo smazat.");
  const path = (data as { image_url?: string } | null)?.image_url;
  if (path && isStoragePath(path)) {
    await supabase.storage.from(PHOTO_BUCKET).remove([path]);
  }
  const outfits = await supabase.from("outfits").select("*");
  for (const outfit of (outfits.data ?? []) as OutfitRow[]) {
    const nextIds = (outfit.item_ids ?? []).filter((itemId) => itemId !== id);
    if (nextIds.length !== (outfit.item_ids ?? []).length) {
      if (!nextIds.length) await supabase.from("outfits").delete().eq("id", outfit.id);
      else await supabase.from("outfits").update({ item_ids: nextIds }).eq("id", outfit.id);
    }
  }
  return loadWardrobe();
}

export async function wearItem(id: string): Promise<AppState> {
  if (!isSupabaseConfigured()) {
    const state = readLocal();
    return writeLocal({
      ...state,
      items: state.items.map((item) => (item.id === id ? { ...item, wornCount: item.wornCount + 1 } : item)),
    });
  }
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase není nastavené.");
  const { data, error } = await supabase.from("wardrobe_items").select("wear_count").eq("id", id).maybeSingle();
  if (error || !data) throw new Error("Nošení se nepodařilo zapsat.");
  const next = ((data as { wear_count: number }).wear_count ?? 0) + 1;
  const update = await supabase
    .from("wardrobe_items")
    .update({ wear_count: next, last_worn_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", id);
  if (update.error) throw new Error("Nošení se nepodařilo zapsat.");
  return loadWardrobe();
}

export async function deleteSamples(): Promise<AppState> {
  if (!isSupabaseConfigured()) {
    const state = readLocal();
    return writeLocal({ ...state, items: state.items.filter((item) => !item.sample) });
  }
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase není nastavené.");
  const { error } = await supabase.from("wardrobe_items").delete().eq("is_sample", true);
  if (error) throw new Error("Ukázky se nepodařilo smazat.");
  return loadWardrobe();
}

export async function saveOutfit(name: string, items: string[]): Promise<AppState> {
  if (!items.length) throw new Error("Přidej aspoň jeden kousek.");
  if (!isSupabaseConfigured()) {
    const state = readLocal();
    return writeLocal({
      ...state,
      outfits: [{ id: `outfit_${Date.now()}`, name: name.trim() || "Outfit", items, createdAt: new Date().toISOString() }, ...state.outfits],
    });
  }
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase není nastavené.");
  const userId = await currentUserId();
  const { error } = await supabase.from("outfits").insert({
    user_id: userId,
    name: name.trim() || "Outfit",
    item_ids: items,
  });
  if (error) throw new Error("Outfit se nepodařilo uložit.");
  return loadWardrobe();
}

export async function deleteOutfit(id: string): Promise<AppState> {
  if (!isSupabaseConfigured()) {
    const state = readLocal();
    return writeLocal({ ...state, outfits: state.outfits.filter((outfit) => outfit.id !== id) });
  }
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase není nastavené.");
  const { error } = await supabase.from("outfits").delete().eq("id", id);
  if (error) throw new Error("Outfit se nepodařilo smazat.");
  return loadWardrobe();
}

export async function saveWish(payload: Record<string, unknown>): Promise<AppState> {
  const name = String(payload.name ?? "").trim();
  if (!name) throw new Error("Zadej název.");
  if (!isSupabaseConfigured()) {
    const state = readLocal();
    const wish: WishItem = {
      id: `wish_${Date.now()}`,
      name,
      catId: String(payload.catId || "accessories"),
      price: Number(payload.price) || 0,
      note: String(payload.note ?? ""),
      done: false,
    };
    return writeLocal({ ...state, wishlist: [wish, ...state.wishlist] });
  }
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase není nastavené.");
  const userId = await currentUserId();
  const note = String(payload.note ?? "");
  const { error } = await supabase.from("wishlist_items").insert({
    user_id: userId,
    name,
    category: String(payload.catId || "accessories"),
    price: String(Number(payload.price) || 0),
    url: note.startsWith("http") ? note : null,
    notes: note,
    purchased: false,
  });
  if (error) throw new Error("Položku se nepodařilo přidat.");
  return loadWardrobe();
}

export async function toggleWish(id: string, done: boolean): Promise<AppState> {
  if (!isSupabaseConfigured()) {
    const state = readLocal();
    return writeLocal({
      ...state,
      wishlist: state.wishlist.map((wish) => (wish.id === id ? { ...wish, done } : wish)),
    });
  }
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase není nastavené.");
  const { error } = await supabase.from("wishlist_items").update({ purchased: done }).eq("id", id);
  if (error) throw new Error("Wishlist se nepodařilo upravit.");
  return loadWardrobe();
}

export async function deleteWish(id: string): Promise<AppState> {
  if (!isSupabaseConfigured()) {
    const state = readLocal();
    return writeLocal({ ...state, wishlist: state.wishlist.filter((wish) => wish.id !== id) });
  }
  const supabase = getSupabase();
  if (!supabase) throw new Error("Supabase není nastavené.");
  const { error } = await supabase.from("wishlist_items").delete().eq("id", id);
  if (error) throw new Error("Položku se nepodařilo smazat.");
  return loadWardrobe();
}

export async function saveCategory(payload: Record<string, unknown>): Promise<AppState> {
  const label = String(payload.label ?? "").trim();
  if (!label) throw new Error("Zadej název kategorie.");
  const state = await loadWardrobe();
  const cat: Category = {
    id: `custom_${Date.now()}`,
    label,
    emoji: String(payload.emoji ?? "👗") || "👗",
    parentId: String(payload.parentId || "top"),
  };
  const customCats = [...state.customCats, cat];
  writeCats(customCats);
  if (!isSupabaseConfigured()) return writeLocal({ ...state, customCats });
  return { ...state, customCats };
}

export async function deleteCategory(id: string): Promise<AppState> {
  const state = await loadWardrobe();
  const customCats = state.customCats.filter((cat) => cat.id !== id);
  writeCats(customCats);
  if (!isSupabaseConfigured()) return writeLocal({ ...state, customCats });
  return { ...state, customCats };
}

export { decodeCategory, emptyState };
