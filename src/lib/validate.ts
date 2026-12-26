import { COLORS, OCCASIONS, SEASONS } from "./categories";
import type { Category, Outfit, WardrobeItem, WishItem } from "./types";

const COLOR_NAMES = new Set(COLORS.map((c) => c.name));
const SEASON_NAMES = new Set<string>(SEASONS);
const OCCASION_NAMES = new Set<string>(OCCASIONS);

const MAX_PHOTO = 1_800_000;
const ID_RE = /^[a-zA-Z0-9._:-]{1,80}$/;

export function isSafeId(id: unknown): id is string {
  return typeof id === "string" && ID_RE.test(id);
}

export function isSafePhoto(photo: unknown): photo is string | null {
  if (photo == null || photo === "") return true;
  if (typeof photo !== "string") return false;
  if (photo.length > MAX_PHOTO) return false;
  if (photo.startsWith("/images/items/") && !photo.includes("..") && !photo.includes("\\")) {
    return /^\/images\/items\/[a-zA-Z0-9._-]+\.(svg|jpg|jpeg|png|webp)$/.test(photo);
  }
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo);
}

function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function cleanStringList(value: unknown, allowed?: Set<string>, max = 12): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const text = entry.trim().slice(0, 40);
    if (!text) continue;
    if (allowed && !allowed.has(text)) continue;
    if (!out.includes(text)) out.push(text);
    if (out.length >= max) break;
  }
  return out;
}

export function parseItem(input: unknown, fallbackId?: string): WardrobeItem | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const id = isSafeId(raw.id) ? raw.id : fallbackId;
  if (!id) return null;
  const name = cleanText(raw.name, 80);
  if (!name) return null;
  const parentCat = cleanText(raw.parentCat, 40) || "top";
  const colorRaw = cleanText(raw.color, 20);
  const photo = raw.photo == null || raw.photo === "" ? null : raw.photo;
  if (!isSafePhoto(photo)) return null;
  const priceNum = typeof raw.price === "number" ? raw.price : Number(raw.price);
  return {
    id,
    name,
    parentCat,
    subcats: cleanStringList(raw.subcats),
    color: colorRaw && COLOR_NAMES.has(colorRaw as (typeof COLORS)[number]["name"]) ? colorRaw : null,
    seasons: cleanStringList(raw.seasons, SEASON_NAMES, 5),
    occasions: cleanStringList(raw.occasions, OCCASION_NAMES, 3),
    store: cleanText(raw.store, 80),
    price: Number.isFinite(priceNum) && priceNum > 0 ? Math.min(priceNum, 1_000_000) : 0,
    notes: cleanText(raw.notes, 500),
    photo: photo || null,
    sample: Boolean(raw.sample),
    wornCount: Math.max(0, Math.min(10_000, Number(raw.wornCount) || 0)),
    addedAt: typeof raw.addedAt === "string" ? raw.addedAt.slice(0, 40) : new Date().toISOString(),
    source: raw.source === "catalog" ? "catalog" : "user",
  };
}

export function parseOutfit(input: unknown, fallbackId?: string): Outfit | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const id = isSafeId(raw.id) ? raw.id : fallbackId;
  if (!id) return null;
  const items = cleanStringList(raw.items, undefined, 6).filter(isSafeId);
  if (!items.length) return null;
  return {
    id,
    name: cleanText(raw.name, 80) || "Outfit",
    items,
    createdAt: typeof raw.createdAt === "string" ? raw.createdAt.slice(0, 40) : new Date().toISOString(),
  };
}

export function parseWish(input: unknown, fallbackId?: string): WishItem | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const id = isSafeId(raw.id) ? raw.id : fallbackId;
  if (!id) return null;
  const name = cleanText(raw.name, 80);
  if (!name) return null;
  const priceNum = typeof raw.price === "number" ? raw.price : Number(raw.price);
  return {
    id,
    name,
    catId: cleanText(raw.catId, 40) || "accessories",
    price: Number.isFinite(priceNum) && priceNum > 0 ? Math.min(priceNum, 1_000_000) : 0,
    note: cleanText(raw.note, 300),
    done: Boolean(raw.done),
  };
}

export function parseCategory(input: unknown, fallbackId?: string): Category | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const id = isSafeId(raw.id) ? raw.id : fallbackId;
  if (!id) return null;
  const label = cleanText(raw.label, 40);
  const parentId = cleanText(raw.parentId, 40);
  if (!label || !parentId) return null;
  return {
    id,
    label,
    emoji: cleanText(raw.emoji, 8) || "🏷️",
    parentId,
  };
}

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
