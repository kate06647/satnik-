"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  COLOR_HEX,
  COLORS,
  DEFAULT_CATEGORIES,
  OCCASIONS,
  SEASON_COLORS,
  SEASONS,
  applySleeveChoice,
  categoryDisplayLabel,
  childCategories,
  descendantIds,
  hasSleeveOptions,
  itemCategoryLabel,
  itemMatchesCategory,
  normalizeSubcats,
  selectedSleeveId,
  sleeveOptions,
  toggleGroupSubcat,
} from "@/lib/categories";
import type { AppState, Category, WardrobeItem } from "@/lib/types";
import { AuthScreen } from "@/components/AuthScreen";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  deleteCategory,
  deleteItem,
  deleteOutfit,
  deleteSamples,
  deleteWish,
  loadWardrobe,
  saveCategory,
  saveItem,
  saveOutfit,
  saveWish,
  toggleWish,
  wearItem,
} from "@/lib/store";

type Page = "wardrobe" | "outfits" | "stats" | "wishlist" | "settings";

const emptyState: AppState = { items: [], outfits: [], wishlist: [], customCats: [], sampleCount: 0 };

function compressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 1200;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error("Fotku se nepodařilo zpracovat."));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Tuhle fotku se nepodařilo načíst."));
    };
    img.src = url;
  });
}

export function WardrobeApp() {
  const [state, setState] = useState<AppState>(emptyState);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState<Page>("wardrobe");
  const [toast, setToast] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [listView, setListView] = useState(false);
  const [parentId, setParentId] = useState("all");
  const [subId, setSubId] = useState<string | null>(null);
  const [sleeveId, setSleeveId] = useState<string | null>(null);
  const [filterColor, setFilterColor] = useState<string | null>(null);
  const [filterSeason, setFilterSeason] = useState<string | null>(null);
  const [filterOccasion, setFilterOccasion] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [editing, setEditing] = useState<WardrobeItem | null | "new">(null);
  const [outfitOpen, setOutfitOpen] = useState(false);
  const [wishOpen, setWishOpen] = useState(false);
  const [catOpen, setCatOpen] = useState(false);
  const [manageCats, setManageCats] = useState(false);
  const toastTimer = useRef<number | null>(null);
  const supabaseOn = isSupabaseConfigured();
  const [sessionReady, setSessionReady] = useState(!supabaseOn);
  const [signedIn, setSignedIn] = useState(!supabaseOn);

  const cats = useMemo(() => [...DEFAULT_CATEGORIES, ...state.customCats], [state.customCats]);
  const parentCats = cats.filter((c) => !c.parentId);
  const catById = (id: string) => cats.find((c) => c.id === id) || { id, label: id, emoji: "👗", parentId: null };
  const subCats = (pid: string) => childCategories(cats, pid);
  const sleeveCats = subId ? sleeveOptions(cats, subId) : [];

  function showToast(msg: string) {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2200);
  }

  async function refresh() {
    const next = await loadWardrobe();
    setState(next);
  }

  useEffect(() => {
    if (!supabaseOn) {
      refresh()
        .then(() => setReady(true))
        .catch((err: Error) => {
          setError(err.message);
          setReady(true);
        });
      return;
    }
    const supabase = getSupabase();
    if (!supabase) {
      setSessionReady(true);
      setReady(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSignedIn(Boolean(data.session));
      setSessionReady(true);
      if (!data.session) setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session));
      if (!session) {
        setState(emptyState);
        setReady(true);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [supabaseOn]);

  useEffect(() => {
    if (!supabaseOn || !signedIn) return;
    setReady(false);
    refresh()
      .then(() => setReady(true))
      .catch((err: Error) => {
        setError(err.message);
        setReady(true);
      });
  }, [supabaseOn, signedIn]);

  const visibleItems = useMemo(() => {
    let items = state.items;
    if (parentId !== "all") {
      if (sleeveId) items = items.filter((i) => i.subcats?.includes(sleeveId));
      else if (subId) items = items.filter((i) => itemMatchesCategory(i.subcats, subId, cats));
      else {
        const childIds = descendantIds(cats, parentId);
        items = items.filter(
          (i) => i.parentCat === parentId || i.subcats?.some((s) => childIds.includes(s)),
        );
      }
    }
    if (filterColor) items = items.filter((i) => i.color === filterColor);
    if (filterSeason) items = items.filter((i) => i.seasons?.includes(filterSeason));
    if (filterOccasion) items = items.filter((i) => i.occasions?.includes(filterOccasion));
    return items;
  }, [state.items, parentId, subId, sleeveId, filterColor, filterSeason, filterOccasion, cats]);

  const detail = state.items.find((i) => i.id === detailId) || null;

  async function run(action: () => Promise<AppState>, ok: string) {
    try {
      setState(await action());
      showToast(ok);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Něco se nepovedlo.");
    }
  }

  if (!sessionReady || !ready) {
    return (
      <div id="app">
        <div className="loading">Otevírám šatník…</div>
      </div>
    );
  }

  if (supabaseOn && !signedIn) {
    return <AuthScreen onSignedIn={() => setSignedIn(true)} />;
  }

  if (error) {
    return (
      <div id="app">
        <div className="error-box">
          <p>Šatník se teď nepodařilo otevřít.</p>
          <p style={{ marginTop: 8 }}>{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div id="app">
      <header id="header">
        <div id="header-title">
          Můj <span>Šatník</span>
        </div>
        <div className="header-actions">
          {page === "wardrobe" && (
            <>
              <button className="header-btn" onClick={() => setFilterOpen((v) => !v)} aria-label="Filtrovat">
                ⌕
              </button>
              <button className="header-btn" onClick={() => setListView((v) => !v)} aria-label="Změnit zobrazení">
                {listView ? "▦" : "☰"}
              </button>
            </>
          )}
          {supabaseOn && (
            <button
              className="header-logout"
              onClick={async () => {
                await getSupabase()?.auth.signOut();
                setSignedIn(false);
              }}
            >
              Odhlásit se
            </button>
          )}
        </div>
      </header>

      <div id="content">
        <section className={`page ${page === "wardrobe" ? "active" : ""}`}>
          {state.sampleCount > 0 && (
            <div className="banner">
              <p>
                <strong>Tohle jsou ukázkové kousky.</strong> Až pošleš fotky svého oblečení, objeví se tady tvoje
                věci. Ukázky můžeš kdykoli smazat.
              </p>
              <div className="banner-actions">
                <button onClick={() => run(() => deleteSamples(), "Ukázky jsou pryč")}>
                  Smazat ukázky
                </button>
              </div>
            </div>
          )}

          {filterOpen && (
            <div id="filter-panel">
              <div className="filter-row">
                <span className="filter-label">Barva</span>
                <div className="chip-scroll" style={{ flex: 1, marginBottom: 0 }}>
                  <button className="color-option" style={{ background: "var(--surface2)", borderColor: "var(--border)" }} onClick={() => setFilterColor(null)}>
                    ✕
                  </button>
                  {COLORS.map((c) => (
                    <button
                      key={c.name}
                      className={`color-option ${filterColor === c.name ? "selected" : ""}`}
                      style={{ background: c.hex }}
                      onClick={() => setFilterColor(c.name)}
                      aria-label={c.name}
                    />
                  ))}
                </div>
              </div>
              <div className="filter-row">
                <span className="filter-label">Sezóna</span>
                <div className="chip-scroll" style={{ flex: 1, marginBottom: 0 }}>
                  <button className={`cat-chip ${!filterSeason ? "active" : ""}`} onClick={() => setFilterSeason(null)}>
                    Vše
                  </button>
                  {SEASONS.filter((s) => s !== "Celoroční").map((s) => (
                    <button key={s} className={`cat-chip ${filterSeason === s ? "active" : ""}`} onClick={() => setFilterSeason(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <div className="filter-row">
                <span className="filter-label">Příležitost</span>
                <div className="occasion-row" style={{ flex: 1 }}>
                  <button className={`cat-chip ${!filterOccasion ? "active" : ""}`} onClick={() => setFilterOccasion(null)}>
                    Vše
                  </button>
                  {OCCASIONS.map((o) => (
                    <button key={o} className={`cat-chip ${filterOccasion === o ? "active" : ""}`} onClick={() => setFilterOccasion(o)}>
                      {o}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="cat-scroll">
            <button className={`cat-chip ${parentId === "all" ? "active" : ""}`} onClick={() => { setParentId("all"); setSubId(null); setSleeveId(null); }}>
              Vše
            </button>
            {parentCats.map((p) => (
              <button
                key={p.id}
                className={`cat-chip ${parentId === p.id ? (subId ? "parent-active" : "active") : ""}`}
                onClick={() => { setParentId(p.id); setSubId(null); setSleeveId(null); }}
              >
                {p.emoji} {p.label}
              </button>
            ))}
          </div>
          {parentId !== "all" && subCats(parentId).length > 0 && (
            <div className="subcat-scroll">
              <button className={`subcat-chip ${!subId ? "active" : ""}`} onClick={() => { setSubId(null); setSleeveId(null); }}>
                Vše
              </button>
              {subCats(parentId).map((s) => (
                <button key={s.id} className={`subcat-chip ${subId === s.id ? (sleeveId ? "parent-active" : "active") : ""}`} onClick={() => { setSubId(s.id); setSleeveId(null); }}>
                  {s.emoji} {s.label}
                </button>
              ))}
            </div>
          )}
          {sleeveCats.length > 0 && (
            <div className="sleeve-scroll" role="group" aria-label="Délka rukávu">
              <button className={`subcat-chip ${!sleeveId ? "active" : ""}`} onClick={() => setSleeveId(null)}>
                Všechny
              </button>
              {sleeveCats.map((s) => (
                <button key={s.id} className={`subcat-chip ${sleeveId === s.id ? "active" : ""}`} onClick={() => setSleeveId(s.id)}>
                  {s.label}
                </button>
              ))}
            </div>
          )}

          {visibleItems.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">👗</div>
              <h3>{state.items.length ? "Tady nic není" : "Šatník je zatím prázdný"}</h3>
              <p>
                {state.items.length
                  ? "Zkus jinou kategorii, barvu nebo příležitost."
                  : "Přidej první kousek tlačítkem + dole, nebo pošli fotku a já ho do šatníku dám za tebe."}
              </p>
            </div>
          ) : (
            <div className={`clothes-grid ${listView ? "list-view" : ""}`}>
              {visibleItems.map((item) => {
                const parent = catById(item.parentCat);
                return (
                  <button key={item.id} className="cloth-card" onClick={() => setDetailId(item.id)}>
                    {item.photo ? (
                      <img className="cloth-img" src={item.photo} alt={item.name} />
                    ) : (
                      <div className="cloth-img-placeholder">{parent.emoji}</div>
                    )}
                    {item.seasons?.[0] && (
                      <div className="cloth-season-dot" style={{ background: SEASON_COLORS[item.seasons[0]] || "#ccc" }} />
                    )}
                    {item.wornCount > 0 && <div className="cloth-worn">{item.wornCount}×</div>}
                    {item.sample && <div className="cloth-sample">ukázka</div>}
                    <div className="cloth-info">
                      <div className="cloth-name">{item.name}</div>
                      <div className="cloth-cat">
                        {item.color && <span className="color-dot" style={{ background: COLOR_HEX[item.color] || "#ccc" }} />}
                        {itemCategoryLabel(item, cats)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className={`page ${page === "outfits" ? "active" : ""}`}>
          <div className="section-head">
            <div>
              <div className="section-title">Moje outfity</div>
              <div className="section-sub">{state.outfits.length} outfitů</div>
            </div>
            <button className="small-btn" onClick={() => setOutfitOpen(true)}>
              + Nový
            </button>
          </div>
          {state.outfits.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">✨</div>
              <h3>Zatím žádné outfity</h3>
              <p>Poskládej si outfit z kousků ve šatníku — třeba do kanceláře, na volný den nebo na večer.</p>
            </div>
          ) : (
            state.outfits.map((outfit) => (
              <div className="outfit-card" key={outfit.id}>
                <div className="outfit-title">
                  <span>{outfit.name}</span>
                  <button className="icon-btn" onClick={() => run(() => deleteOutfit(outfit.id), "Outfit smazán")}>
                    🗑
                  </button>
                </div>
                <div className="outfit-pieces">
                  {outfit.items.map((id) => {
                    const item = state.items.find((w) => w.id === id);
                    if (!item) return null;
                    return (
                      <div className="outfit-piece" key={id}>
                        {item.photo ? <img src={item.photo} alt={item.name} /> : catById(item.parentCat).emoji}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </section>

        <section className={`page ${page === "stats" ? "active" : ""}`}>
          <div className="section-title" style={{ marginBottom: 16 }}>
            Přehled šatníku
          </div>
          <div className="stats-row">
            <div className="stat-card"><div className="stat-num">{state.items.length}</div><div className="stat-label">Kusů celkem</div></div>
            <div className="stat-card"><div className="stat-num">{state.outfits.length}</div><div className="stat-label">Outfitů</div></div>
            <div className="stat-card"><div className="stat-num">{state.items.filter((i) => i.wornCount > 0).length}</div><div className="stat-label">Nošených kusů</div></div>
            <div className="stat-card"><div className="stat-num">{state.wishlist.length}</div><div className="stat-label">Wishlist</div></div>
          </div>
          <div className="panel">
            <div className="section-title" style={{ fontSize: 18, marginBottom: 14 }}>Kategorie</div>
            {parentCats.map((cat) => {
              const count = state.items.filter((i) => i.parentCat === cat.id).length;
              const max = Math.max(...parentCats.map((p) => state.items.filter((i) => i.parentCat === p.id).length), 1);
              return (
                <div className="bar-row" key={cat.id}>
                  <span className="bar-cat">{cat.emoji} {cat.label}</span>
                  <div className="bar-track"><div className="bar-fill" style={{ width: `${(count / max) * 100}%` }} /></div>
                  <span className="bar-num">{count}</span>
                </div>
              );
            })}
          </div>
          <div className="panel">
            <div className="section-title" style={{ fontSize: 18, marginBottom: 14 }}>Nejnošenější</div>
            {state.items.filter((i) => i.wornCount > 0).length === 0 ? (
              <div style={{ fontSize: 13, color: "var(--text3)" }}>Zatím žádné záznamy nošení.</div>
            ) : (
              <div className="top-worn-row">
                {[...state.items].filter((i) => i.wornCount > 0).sort((a, b) => b.wornCount - a.wornCount).slice(0, 8).map((item) => (
                  <div className="top-worn-card" key={item.id}>
                    <div className="top-worn-img">{item.photo ? <img src={item.photo} alt="" /> : catById(item.parentCat).emoji}</div>
                    <div className="top-worn-name">{item.name}</div>
                    <div className="top-worn-count">{item.wornCount}× nošeno</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="panel">
            <div className="section-title" style={{ fontSize: 18, marginBottom: 12 }}>Celková hodnota</div>
            <div style={{ fontFamily: "Cormorant Garamond, serif", fontSize: 32, fontWeight: 600 }}>
              {state.items.reduce((s, i) => s + (i.price || 0), 0).toLocaleString("cs")} Kč
            </div>
            <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 4 }}>z položek s vyplněnou cenou</div>
          </div>
        </section>

        <section className={`page ${page === "wishlist" ? "active" : ""}`}>
          <div className="section-head">
            <div>
              <div className="section-title">Wishlist</div>
              <div className="section-sub">{state.wishlist.length} položek</div>
            </div>
            <button className="small-btn" onClick={() => setWishOpen(true)}>+ Přidat</button>
          </div>
          {state.wishlist.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon">🛍️</div>
              <h3>Wishlist je prázdný</h3>
              <p>Sem si můžeš napsat kousky, které se ti líbí a chceš je mít ve skříni.</p>
            </div>
          ) : (
            state.wishlist.map((wish) => {
              const cat = catById(wish.catId || "accessories");
              return (
                <div className="wish-card" key={wish.id} style={{ opacity: wish.done ? 0.55 : 1 }}>
                  <div className="wish-emoji">{cat.emoji}</div>
                  <div className="wish-info">
                    <div className="wish-name" style={{ textDecoration: wish.done ? "line-through" : "none" }}>{wish.name}</div>
                    <div className="wish-detail">{cat.label}{wish.note ? ` · ${wish.note}` : ""}</div>
                  </div>
                  {wish.price > 0 && <div className="wish-price">{wish.price.toLocaleString("cs")} Kč</div>}
                  <button
                    className={`wish-check ${wish.done ? "done" : ""}`}
                    onClick={() => run(() => toggleWish(wish.id, !wish.done), wish.done ? "Vráceno na seznam" : "Máš to ✓")}
                  >
                    {wish.done ? "✓" : "○"}
                  </button>
                  <button className="icon-btn" onClick={() => run(() => deleteWish(wish.id), "Odstraněno")}>🗑</button>
                </div>
              );
            })
          )}
        </section>

        <section className={`page ${page === "settings" ? "active" : ""}`}>
          <div className="section-title" style={{ marginBottom: 16 }}>Nastavení</div>
          <div className="settings-section">
            <div className="help-box" style={{ padding: 16 }}>
              {supabaseOn
                ? "Šatník je uložený u tvého účtu, takže ho uvidíš stejně na telefonu i na počítači."
                : "Teď běží ukázkový režim v tomto prohlížeči. Po nastavení Supabase se šatník synchronizuje mezi zařízeními."}
            </div>
          </div>
          <div className="settings-section">
            <button className="settings-row" onClick={() => setCatOpen(true)}>
              <div>
                <div className="settings-row-label">Přidat vlastní kategorii</div>
                <div className="settings-row-sub">Třeba overaly, kimona nebo šátky</div>
              </div>
              <span style={{ color: "var(--text3)" }}>›</span>
            </button>
            <button className="settings-row" onClick={() => setManageCats(true)}>
              <div>
                <div className="settings-row-label">Spravovat vlastní kategorie</div>
                <div className="settings-row-sub">Zobrazit a mazat vlastní kategorie</div>
              </div>
              <span style={{ color: "var(--text3)" }}>›</span>
            </button>
          </div>
          {state.sampleCount > 0 && (
            <div className="settings-section">
              <button className="settings-row" onClick={() => run(() => deleteSamples(), "Ukázky jsou pryč")}>
                <div>
                  <div className="settings-row-label">Smazat ukázkové kousky</div>
                  <div className="settings-row-sub">Ve šatníku zůstanou jen tvoje věci</div>
                </div>
                <span style={{ color: "var(--text3)" }}>›</span>
              </button>
            </div>
          )}
          <div style={{ textAlign: "center", padding: "24px 0", fontSize: 12, color: "var(--text3)" }}>
            {supabaseOn ? "Můj Šatník · uloženo u tvého účtu" : "Můj Šatník · ukázkový režim v tomto prohlížeči"}
          </div>
        </section>
      </div>

      <nav id="nav">
        {([
          ["wardrobe", "Šatník", "M3 9l1-5h3l2 3h6l2-3h3l1 5M3 9l1 11h16l1-11M3 9h18"],
          ["outfits", "Outfity", ""],
          ["stats", "Přehled", "M18 20V10M12 20V4M6 20v-6"],
          ["wishlist", "Wishlist", "M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"],
          ["settings", "Více", ""],
        ] as const).map(([id, label, path]) => (
          <button key={id} className={`nav-btn ${page === id ? "active" : ""}`} onClick={() => setPage(id)}>
            {id === "outfits" ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="13" y="3" width="8" height="8" rx="1" /><rect x="3" y="13" width="8" height="8" rx="1" /><rect x="13" y="13" width="8" height="8" rx="1" /></svg>
            ) : id === "settings" ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d={path} /></svg>
            )}
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {page === "wardrobe" && (
        <button className="fab" onClick={() => setEditing("new")} aria-label="Přidat oblečení">
          ＋
        </button>
      )}
      <div id="toast" className={toast ? "show" : ""}>{toast}</div>

      {detail && (
        <DetailSheet
          item={detail}
          catById={catById}
          onClose={() => setDetailId(null)}
          onEdit={() => { setEditing(detail); setDetailId(null); }}
          onWear={() => run(() => wearItem(detail.id), "Zapsáno, že jsi to měla na sobě")}
          onDelete={() => {
            if (!confirm("Smazat tento kousek?")) return;
            setDetailId(null);
            run(() => deleteItem(detail.id), "Smazáno");
          }}
        />
      )}

      {editing && (
        <ItemForm
          item={editing === "new" ? null : editing}
          cats={cats}
          parentCats={parentCats}
          subCats={subCats}
          onClose={() => setEditing(null)}
          onSave={async (payload) => {
            if (editing === "new") await run(() => saveItem(payload), "Přidáno do šatníku ✓");
            else await run(() => saveItem(payload, editing.id), "Změny uloženy ✓");
            setEditing(null);
          }}
          onError={showToast}
        />
      )}

      {outfitOpen && (
        <OutfitForm
          items={state.items}
          catById={catById}
          onClose={() => setOutfitOpen(false)}
          onSave={async (name, ids) => {
            await run(() => saveOutfit(name, ids), "Outfit uložen ✓");
            setOutfitOpen(false);
          }}
          onError={showToast}
        />
      )}

      {wishOpen && (
        <WishForm
          cats={cats}
          onClose={() => setWishOpen(false)}
          onSave={async (payload) => {
            await run(() => saveWish(payload), "Přidáno na wishlist ✓");
            setWishOpen(false);
          }}
          onError={showToast}
        />
      )}

      {catOpen && (
        <CatForm
          parentCats={parentCats}
          onClose={() => setCatOpen(false)}
          onSave={async (payload) => {
            await run(() => saveCategory(payload), "Kategorie přidána ✓");
            setCatOpen(false);
          }}
          onError={showToast}
        />
      )}

      {manageCats && (
        <div className="modal-overlay" onClick={() => setManageCats(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-handle" />
            <div className="modal-title">Vlastní kategorie</div>
            {state.customCats.length === 0 ? (
              <div style={{ textAlign: "center", padding: 24, color: "var(--text3)" }}>Zatím žádné vlastní kategorie.</div>
            ) : (
              state.customCats.map((c) => (
                <div className="custom-cat-item" key={c.id}>
                  <span style={{ fontSize: 22, width: 32, textAlign: "center" }}>{c.emoji}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 500, fontSize: 14 }}>{c.label}</div>
                    <div style={{ fontSize: 12, color: "var(--text3)" }}>pod: {catById(c.parentId || "").label}</div>
                  </div>
                  <button className="icon-btn" onClick={() => run(() => deleteCategory(c.id), "Kategorie smazána")}>🗑</button>
                </div>
              ))
            )}
            <button className="btn-secondary" style={{ width: "100%", marginTop: 16 }} onClick={() => setManageCats(false)}>Zavřít</button>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailSheet({
  item, catById, onClose, onEdit, onWear, onDelete,
}: {
  item: WardrobeItem;
  catById: (id: string) => Category;
  onClose: () => void;
  onEdit: () => void;
  onWear: () => void;
  onDelete: () => void;
}) {
  const parent = catById(item.parentCat);
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />
        {item.photo ? <img className="detail-img" src={item.photo} alt={item.name} /> : <div className="detail-img-placeholder">{parent.emoji}</div>}
        <div className="detail-name">{item.name}</div>
        <div className="detail-meta">
          <span className="detail-tag">{parent.emoji} {parent.label}</span>
          {(item.subcats || []).map((s) => <span className="detail-tag" key={s}>{catById(s).emoji} {catById(s).label}</span>)}
          {item.color && <span className="detail-tag"><span className="color-dot" style={{ background: COLOR_HEX[item.color] || "#ccc" }} />{item.color}</span>}
          {(item.seasons || []).map((s) => <span className="detail-tag" key={s}>{s}</span>)}
          {(item.occasions || []).map((s) => <span className="detail-tag" key={s}>{s}</span>)}
          {item.sample && <span className="detail-tag">ukázka</span>}
        </div>
        {item.store && <div className="detail-row"><span className="detail-row-label">Kde koupeno</span><span className="detail-row-val">{item.store}</span></div>}
        {item.price > 0 && <div className="detail-row"><span className="detail-row-label">Cena</span><span className="detail-row-val">{item.price.toLocaleString("cs")} Kč</span></div>}
        <div className="detail-row"><span className="detail-row-label">Počet nošení</span><span className="detail-row-val">{item.wornCount}×</span></div>
        {item.notes && <div className="detail-notes">{item.notes}</div>}
        <div className="detail-actions">
          <button className="btn-secondary" onClick={onWear}>Měla jsem na sobě</button>
          <button className="btn-primary" onClick={onEdit}>Upravit</button>
          <button className="btn-danger" onClick={onDelete}>Smazat</button>
        </div>
        <button className="btn-secondary" style={{ width: "100%", marginTop: 10 }} onClick={onClose}>Zavřít</button>
      </div>
    </div>
  );
}

function ItemForm({
  item, cats, parentCats, subCats, onClose, onSave, onError,
}: {
  item: WardrobeItem | null;
  cats: Category[];
  parentCats: Category[];
  subCats: (pid: string) => Category[];
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const [name, setName] = useState(item?.name || "");
  const [parentCat, setParentCat] = useState(item?.parentCat || "top");
  const [subcats, setSubcats] = useState<string[]>(normalizeSubcats(item?.subcats || [], cats));
  const [color, setColor] = useState<string | null>(item?.color || null);
  const [seasons, setSeasons] = useState<string[]>(item?.seasons || []);
  const [occasions, setOccasions] = useState<string[]>(item?.occasions || []);
  const [store, setStore] = useState(item?.store || "");
  const [price, setPrice] = useState(item?.price ? String(item.price) : "");
  const [notes, setNotes] = useState(item?.notes || "");
  const [photo, setPhoto] = useState<string | null>(item?.photo || null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const sleeveGroups = [...new Set(subcats.flatMap((id) => {
    if (hasSleeveOptions(cats, id)) return [id];
    const parentId = cats.find((entry) => entry.id === id)?.parentId;
    return parentId && hasSleeveOptions(cats, parentId) ? [parentId] : [];
  }))];

  async function onFile(file?: File) {
    if (!file) return;
    try {
      setPhoto(await compressPhoto(file));
    } catch (err) {
      onError(err instanceof Error ? err.message : "Fotku se nepodařilo načíst.");
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />
        <div className="modal-title">{item ? "Upravit oblečení" : "Přidat oblečení"}</div>
        <div className="photo-upload" onClick={() => galleryRef.current?.click()}>
          {photo ? <img src={photo} alt="" /> : <><div className="photo-upload-icon">📷</div><div className="photo-upload-text">Klepni pro výběr fotky</div></>}
        </div>
        <div className="photo-btns">
          <button className="photo-btn" type="button" onClick={() => cameraRef.current?.click()}>Vyfotit</button>
          <button className="photo-btn" type="button" onClick={() => galleryRef.current?.click()}>Z galerie</button>
        </div>
        <input ref={galleryRef} className="hidden-file" type="file" accept="image/*" onChange={(e) => onFile(e.target.files?.[0])} />
        <input ref={cameraRef} className="hidden-file" type="file" accept="image/*" capture="environment" onChange={(e) => onFile(e.target.files?.[0])} />
        <div className="form-group">
          <label className="form-label">Název</label>
          <input className="form-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="např. Bílé tričko" />
        </div>
        <div className="form-group">
          <label className="form-label">Hlavní kategorie</label>
          <select className="form-select" value={parentCat} onChange={(e) => { setParentCat(e.target.value); setSubcats([]); }}>
            {parentCats.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.label}</option>)}
          </select>
        </div>
        {subCats(parentCat).length > 0 && (
          <div className="form-group">
            <label className="form-label">Podkategorie</label>
            <div className="subcat-picker">
              {subCats(parentCat).map((s) => (
                <button
                  type="button"
                  key={s.id}
                  className={`subcat-pick-chip ${itemMatchesCategory(subcats, s.id, cats) ? "selected" : ""}`}
                  onClick={() => setSubcats((cur) => hasSleeveOptions(cats, s.id) ? toggleGroupSubcat(cur, s.id, cats) : (cur.includes(s.id) ? cur.filter((x) => x !== s.id) : [...cur, s.id]))}
                >
                  {s.emoji} {s.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {sleeveGroups.map((groupId) => {
          const group = cats.find((entry) => entry.id === groupId);
          const selected = selectedSleeveId(subcats, groupId, cats);
          return (
            <div className="form-group" key={groupId}>
              <label className="form-label">Délka rukávu{group ? ` · ${group.label}` : ""}</label>
              <div className="subcat-picker">
                {sleeveOptions(cats, groupId).map((option) => (
                  <button
                    type="button"
                    key={option.id}
                    className={`subcat-pick-chip ${selected === option.id ? "selected" : ""}`}
                    onClick={() => setSubcats((cur) => applySleeveChoice(cur, groupId, selected === option.id ? null : option.id, cats))}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        <div className="form-group">
          <label className="form-label">Barva</label>
          <div className="color-row">
            {COLORS.map((c) => (
              <button
                type="button"
                key={c.name}
                className={`color-option ${color === c.name ? "selected" : ""}`}
                style={{ background: c.hex }}
                onClick={() => setColor(c.name)}
                aria-label={c.name}
              />
            ))}
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Sezóna</label>
          <div className="season-row">
            {SEASONS.map((s) => (
              <button type="button" key={s} className={`season-chip ${seasons.includes(s) ? "selected" : ""}`} onClick={() => setSeasons((cur) => cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s])}>
                {s}
              </button>
            ))}
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Příležitost</label>
          <div className="occasion-row">
            {OCCASIONS.map((o) => (
              <button type="button" key={o} className={`occasion-chip ${occasions.includes(o) ? "selected" : ""}`} onClick={() => setOccasions((cur) => cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o])}>
                {o}
              </button>
            ))}
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Kde koupeno</label>
          <input className="form-input" value={store} onChange={(e) => setStore(e.target.value)} placeholder="např. Zara, H&M…" />
        </div>
        <div className="form-group">
          <label className="form-label">Cena (Kč)</label>
          <input className="form-input" type="number" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0" />
        </div>
        <div className="form-group">
          <label className="form-label">Poznámky</label>
          <textarea className="form-textarea" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="S čím se to hodí, jak se o to starat…" />
        </div>
        <div className="detail-actions">
          <button className="btn-secondary" onClick={onClose}>Zrušit</button>
          <button
            className="btn-primary"
            onClick={() => {
              if (!name.trim()) { onError("Zadej prosím název."); return; }
              onSave({ name, parentCat, subcats: normalizeSubcats(subcats, cats), color, seasons, occasions, store, price: Number(price) || 0, notes, photo });
            }}
          >
            Uložit
          </button>
        </div>
      </div>
    </div>
  );
}

function OutfitForm({
  items, catById, onClose, onSave, onError,
}: {
  items: WardrobeItem[];
  catById: (id: string) => Category;
  onClose: () => void;
  onSave: (name: string, ids: string[]) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [slots, setSlots] = useState<(string | null)[]>([null, null, null, null, null, null]);
  const [picker, setPicker] = useState<number | null>(null);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />
        <div className="modal-title">Nový outfit</div>
        <div className="form-group">
          <label className="form-label">Název outfitu</label>
          <input className="form-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="např. Do kanceláře" />
        </div>
        <label className="form-label" style={{ marginBottom: 10 }}>Vyber kousky</label>
        <div className="outfit-slots-grid">
          {slots.map((id, i) => {
            const item = id ? items.find((w) => w.id === id) : null;
            return (
              <div key={i} className={`outfit-slot ${item ? "filled" : ""}`} onClick={() => setPicker(i)}>
                {item ? (
                  <>
                    {item.photo ? <img src={item.photo} alt="" /> : catById(item.parentCat).emoji}
                    <button className="outfit-slot-x" onClick={(e) => { e.stopPropagation(); setSlots((cur) => cur.map((v, idx) => idx === i ? null : v)); }}>✕</button>
                  </>
                ) : (
                  <>＋<span className="slot-label">Kus {i + 1}</span></>
                )}
              </div>
            );
          })}
        </div>
        <div className="detail-actions">
          <button className="btn-secondary" onClick={onClose}>Zrušit</button>
          <button className="btn-primary" onClick={() => {
            const ids = slots.filter(Boolean) as string[];
            if (!ids.length) { onError("Přidej aspoň jeden kousek."); return; }
            onSave(name, ids);
          }}>Uložit outfit</button>
        </div>
      </div>
      {picker !== null && (
        <div className="modal-overlay" onClick={() => setPicker(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-handle" />
            <div className="modal-title">Vyber kousek oblečení</div>
            <div className="picker-grid">
              {items.length === 0 ? (
                <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: 20, color: "var(--text3)" }}>Šatník je prázdný</div>
              ) : items.map((item) => (
                <button
                  key={item.id}
                  className={`picker-item ${slots.includes(item.id) ? "selected" : ""}`}
                  onClick={() => { setSlots((cur) => cur.map((v, idx) => idx === picker ? item.id : v)); setPicker(null); }}
                >
                  {item.photo ? <img src={item.photo} alt="" /> : catById(item.parentCat).emoji}
                  <div className="picker-item-name">{item.name}</div>
                </button>
              ))}
            </div>
            <button className="btn-secondary" style={{ width: "100%", marginTop: 16 }} onClick={() => setPicker(null)}>Zrušit</button>
          </div>
        </div>
      )}
    </div>
  );
}

function WishForm({
  cats, onClose, onSave, onError,
}: {
  cats: Category[];
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const [name, setName] = useState("");
  const [catId, setCatId] = useState(cats[0]?.id || "accessories");
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />
        <div className="modal-title">Přidat do wishlistu</div>
        <div className="form-group"><label className="form-label">Název</label><input className="form-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="např. Béžový kabát" /></div>
        <div className="form-group">
          <label className="form-label">Kategorie</label>
          <select className="form-select" value={catId} onChange={(e) => setCatId(e.target.value)}>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.emoji} {categoryDisplayLabel(c, cats)}</option>)}
          </select>
        </div>
        <div className="form-group"><label className="form-label">Odhadovaná cena (Kč)</label><input className="form-input" type="number" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
        <div className="form-group"><label className="form-label">Odkaz nebo poznámka</label><input className="form-input" value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <div className="detail-actions">
          <button className="btn-secondary" onClick={onClose}>Zrušit</button>
          <button className="btn-primary" onClick={() => { if (!name.trim()) { onError("Zadej název."); return; } onSave({ name, catId, price: Number(price) || 0, note }); }}>Přidat</button>
        </div>
      </div>
    </div>
  );
}

function CatForm({
  parentCats, onClose, onSave, onError,
}: {
  parentCats: Category[];
  onClose: () => void;
  onSave: (payload: Record<string, unknown>) => Promise<void>;
  onError: (msg: string) => void;
}) {
  const [label, setLabel] = useState("");
  const [emoji, setEmoji] = useState("👗");
  const [parentId, setParentId] = useState(parentCats[0]?.id || "top");
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />
        <div className="modal-title">Nová kategorie</div>
        <div className="form-group"><label className="form-label">Název kategorie</label><input className="form-input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="např. Overaly" /></div>
        <div className="form-group"><label className="form-label">Ikona</label><input className="form-input" value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={4} style={{ fontSize: 24, textAlign: "center" }} /></div>
        <div className="form-group">
          <label className="form-label">Patří pod skupinu</label>
          <select className="form-select" value={parentId} onChange={(e) => setParentId(e.target.value)}>
            {parentCats.map((p) => <option key={p.id} value={p.id}>{p.emoji} {p.label}</option>)}
          </select>
        </div>
        <div className="detail-actions">
          <button className="btn-secondary" onClick={onClose}>Zrušit</button>
          <button className="btn-primary" onClick={() => { if (!label.trim()) { onError("Zadej název kategorie."); return; } onSave({ label, emoji, parentId }); }}>Vytvořit</button>
        </div>
      </div>
    </div>
  );
}
