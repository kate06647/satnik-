# Můj Šatník

Virtuální šatník pro Katku. Aplikace je v češtině, má tmavý navy vzhled a po nastavení Supabase se synchronizuje mezi telefonem a počítačem.

## Vercel + Supabase

Framework: Next.js  
Kořenová složka: kořen tohoto repozitáře

Na Vercelu nastav tyto proměnné:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Když proměnné chybí, aplikace spadne do lokálního ukázkového režimu a nespadne při buildu.

Po přihlášení e-mailem a heslem se kousky, fotky, outfity a wishlist ukládají do tabulek `wardrobe_items`, `outfits` a `wishlist_items`. Fotky jdou do privátního bucketu `wardrobe-photos` pod cestou `<user_id>/...` a zobrazují se přes signed URL. Ukázkové obrázky zůstávají na `/images/...`.

## Spuštění

```bash
npm install
npm run dev
```

Původní prototyp je v `satnik.html`.
