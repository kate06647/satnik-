# Můj Šatník

Virtuální šatník pro Katku. Aplikace je v češtině, funguje na iPhonu i na počítači a katalog oblečení je uložený v repozitáři, ne jen v prohlížeči.

## Jak přidat nový kousek z fotky

1. Ulož fotku do `public/images/items/`, třeba `public/images/items/modra-kosile.jpg`.
2. Do `data/wardrobe.json` přidej položku do pole `items`:

```json
{
  "id": "modra-kosile",
  "name": "Modrá košile",
  "parentCat": "top",
  "subcats": ["top_kosile"],
  "color": "Modrá",
  "seasons": ["Jaro", "Podzim"],
  "occasions": ["kancelář"],
  "store": "",
  "price": 0,
  "notes": "",
  "photo": "/images/items/modra-kosile.jpg",
  "sample": false,
  "wornCount": 0
}
```

3. Znovu publikuj aplikaci. Nový kousek se hned objeví na telefonu i na počítači.

Ukázkové kousky mají `"sample": true`. Až budou ve šatníku skutečné fotky, ukázky z katalogu smaž, nebo je Katka smaže přímo v aplikaci.

Kousky přidané v aplikaci, outfity, wishlist a počty nošení se ukládají do databáze. `data/wardrobe.json` zůstává hlavním katalogem, který jde snadno doplnit.

## Spuštění

```bash
npm install
npm run dev
```

Původní prototyp je v `satnik.html`.
