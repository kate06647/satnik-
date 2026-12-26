export type Occasion = "kancelář" | "volný čas" | "společenské";

export type Category = {
  id: string;
  label: string;
  emoji: string;
  parentId: string | null;
};

export type WardrobeItem = {
  id: string;
  name: string;
  parentCat: string;
  subcats: string[];
  color: string | null;
  seasons: string[];
  occasions: string[];
  store: string;
  price: number;
  notes: string;
  photo: string | null;
  imagePath?: string | null;
  sample?: boolean;
  wornCount: number;
  addedAt?: string;
  source?: "catalog" | "user";
};

export type Outfit = {
  id: string;
  name: string;
  items: string[];
  createdAt: string;
};

export type WishItem = {
  id: string;
  name: string;
  catId: string;
  price: number;
  note: string;
  done: boolean;
};

export type AppState = {
  items: WardrobeItem[];
  outfits: Outfit[];
  wishlist: WishItem[];
  customCats: Category[];
  sampleCount: number;
};
