import type { Category } from "./types";

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "top", label: "Vrchní díly", emoji: "👕", parentId: null },
  { id: "bottom", label: "Spodní díly", emoji: "👖", parentId: null },
  { id: "dress", label: "Šaty & overaly", emoji: "👗", parentId: null },
  { id: "outer", label: "Svrchní oblečení", emoji: "🧥", parentId: null },
  { id: "shoes", label: "Boty", emoji: "👟", parentId: null },
  { id: "accessories", label: "Doplňky", emoji: "👜", parentId: null },
  { id: "underwear", label: "Spodní prádlo & pyžama", emoji: "🩱", parentId: null },
  { id: "sport", label: "Sportovní", emoji: "🏋️", parentId: null },

  { id: "top_tricka", label: "Trička", emoji: "👕", parentId: "top" },
  { id: "top_tricka_kratky", label: "S krátkým rukávem", emoji: "👕", parentId: "top_tricka" },
  { id: "top_tricka_dlouhy", label: "S dlouhým rukávem", emoji: "👕", parentId: "top_tricka" },
  { id: "top_halenky", label: "Halenky", emoji: "👚", parentId: "top" },
  { id: "top_halenky_kratky", label: "S krátkým rukávem", emoji: "👚", parentId: "top_halenky" },
  { id: "top_halenky_dlouhy", label: "S dlouhým rukávem", emoji: "👚", parentId: "top_halenky" },
  { id: "top_kosile", label: "Košile", emoji: "👔", parentId: "top" },
  { id: "top_saka", label: "Saka", emoji: "🥼", parentId: "top" },
  { id: "top_svetry", label: "Svetry & mikiny", emoji: "🧶", parentId: "top" },
  { id: "top_bundy", label: "Bundy lehké", emoji: "🫧", parentId: "top" },
  { id: "top_kabaty", label: "Kabáty", emoji: "🧥", parentId: "top" },
  { id: "top_svetriky", label: "Lehké svetříky", emoji: "🎀", parentId: "top" },

  { id: "bot_sukne", label: "Sukně", emoji: "👗", parentId: "bottom" },
  { id: "bot_dziny", label: "Džíny", emoji: "👖", parentId: "bottom" },
  { id: "bot_platene", label: "Plátěné kalhoty", emoji: "🩳", parentId: "bottom" },

  { id: "dress_letni", label: "Šaty letní", emoji: "🌸", parentId: "dress" },
  { id: "dress_zimni", label: "Šaty zimní", emoji: "❄️", parentId: "dress" },
  { id: "dress_podzim", label: "Šaty podzimní", emoji: "🍂", parentId: "dress" },
  { id: "dress_overal", label: "Overaly", emoji: "👗", parentId: "dress" },

  { id: "outer_bundy", label: "Zimní bundy", emoji: "🧥", parentId: "outer" },
  { id: "outer_kabaty", label: "Kabáty", emoji: "🪄", parentId: "outer" },
  { id: "outer_vesty", label: "Vesty", emoji: "🦺", parentId: "outer" },

  { id: "shoes_podpatek", label: "Boty na podpatku", emoji: "👠", parentId: "shoes" },
  { id: "shoes_tenisky", label: "Tenisky", emoji: "👟", parentId: "shoes" },
  { id: "shoes_podzimni", label: "Podzimní boty", emoji: "🥾", parentId: "shoes" },
  { id: "shoes_letni", label: "Letní boty", emoji: "🩴", parentId: "shoes" },
  { id: "shoes_cizmy", label: "Čižmy & kozačky", emoji: "🥿", parentId: "shoes" },

  { id: "acc_sperky", label: "Šperky", emoji: "💍", parentId: "accessories" },
  { id: "acc_kabelky", label: "Kabelky", emoji: "👜", parentId: "accessories" },
  { id: "acc_ostatni", label: "Ostatní", emoji: "🎒", parentId: "accessories" },
];

export const COLORS = [
  { name: "Černá", hex: "#222" },
  { name: "Bílá", hex: "#f5f5f5" },
  { name: "Šedá", hex: "#888" },
  { name: "Červená", hex: "#c0392b" },
  { name: "Modrá", hex: "#2980b9" },
  { name: "Zelená", hex: "#27ae60" },
  { name: "Žlutá", hex: "#f39c12" },
  { name: "Oranžová", hex: "#e67e22" },
  { name: "Fialová", hex: "#9b59b6" },
  { name: "Růžová", hex: "#e91e8c" },
  { name: "Béžová", hex: "#C8A87E" },
  { name: "Hnědá", hex: "#5d4037" },
] as const;

export const SEASONS = ["Jaro", "Léto", "Podzim", "Zima", "Celoroční"] as const;
export const OCCASIONS = ["kancelář", "volný čas", "společenské"] as const;

export const SEASON_COLORS: Record<string, string> = {
  Jaro: "#a8d8a8",
  Léto: "#f9ca74",
  Podzim: "#d4956a",
  Zima: "#90b4ce",
  Celoroční: "#b5aac8",
};

export const COLOR_HEX: Record<string, string> = Object.fromEntries(
  COLORS.map((c) => [c.name, c.hex]),
);

export function childCategories(cats: Category[], parentId: string): Category[] {
  return cats.filter((cat) => cat.parentId === parentId);
}

export function descendantIds(cats: Category[], parentId: string): string[] {
  const children = childCategories(cats, parentId);
  return children.flatMap((child) => [child.id, ...descendantIds(cats, child.id)]);
}

export function isSleeveGroup(cats: Category[], groupId: string): boolean {
  const group = cats.find((cat) => cat.id === groupId);
  if (!group?.parentId) return false;
  const parent = cats.find((cat) => cat.id === group.parentId);
  return Boolean(parent && !parent.parentId && childCategories(cats, groupId).length > 0);
}

export function sleeveOptions(cats: Category[], groupId: string): Category[] {
  return isSleeveGroup(cats, groupId) ? childCategories(cats, groupId) : [];
}

export function hasSleeveOptions(cats: Category[], groupId: string): boolean {
  return isSleeveGroup(cats, groupId);
}

export function itemMatchesCategory(subcats: string[] | undefined, categoryId: string, cats: Category[]): boolean {
  const ids = new Set([categoryId, ...descendantIds(cats, categoryId)]);
  return (subcats ?? []).some((id) => ids.has(id));
}

export function selectedSleeveId(subcats: string[], groupId: string, cats: Category[]): string | null {
  const optionIds = new Set(sleeveOptions(cats, groupId).map((option) => option.id));
  return subcats.find((id) => optionIds.has(id)) ?? null;
}

export function applySleeveChoice(subcats: string[], groupId: string, sleeveId: string | null, cats: Category[]): string[] {
  const optionIds = new Set(sleeveOptions(cats, groupId).map((option) => option.id));
  const next = subcats.filter((id) => !optionIds.has(id));
  if (!next.includes(groupId)) next.push(groupId);
  if (sleeveId) next.push(sleeveId);
  return next;
}

export function normalizeSubcats(subcats: string[], cats: Category[]): string[] {
  const next = subcats.filter((id) => {
    const cat = cats.find((entry) => entry.id === id);
    return Boolean(cat?.parentId);
  });
  for (const id of [...next]) {
    const cat = cats.find((entry) => entry.id === id);
    if (cat?.parentId && hasSleeveOptions(cats, cat.parentId) && !next.includes(cat.parentId)) {
      next.push(cat.parentId);
    }
  }
  return next;
}

export function toggleGroupSubcat(subcats: string[], groupId: string, cats: Category[]): string[] {
  const optionIds = sleeveOptions(cats, groupId).map((option) => option.id);
  if (subcats.includes(groupId) || optionIds.some((id) => subcats.includes(id))) {
    return subcats.filter((id) => id !== groupId && !optionIds.includes(id));
  }
  return [...subcats, groupId];
}

export function categoryDisplayLabel(cat: Category, cats: Category[]): string {
  if (!cat.parentId) return cat.label;
  const parent = cats.find((entry) => entry.id === cat.parentId);
  if (parent?.parentId) return `${parent.label} · ${cat.label}`;
  return cat.label;
}

export function itemCategoryLabel(item: { parentCat: string; subcats?: string[] }, cats: Category[]): string {
  const byId = (id: string) => cats.find((cat) => cat.id === id);
  const nested = (item.subcats ?? []).map(byId).find((cat) => cat?.parentId && byId(cat.parentId)?.parentId);
  if (nested?.parentId) {
    const parent = byId(nested.parentId);
    const sleeve = nested.id.endsWith("_kratky")
      ? "krátký rukáv"
      : nested.id.endsWith("_dlouhy")
        ? "dlouhý rukáv"
        : nested.label;
    return parent ? `${parent.label} · ${sleeve}` : nested.label;
  }
  const first = item.subcats?.[0] ? byId(item.subcats[0]) : null;
  if (first) return first.label;
  return byId(item.parentCat)?.label ?? item.parentCat;
}
