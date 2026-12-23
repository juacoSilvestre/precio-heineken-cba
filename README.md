# Precios de Heineken en Córdoba

A one-page site that compares Heineken prices at supermarket chains in Córdoba, Argentina. It compares by size (porrón 330 ml, lata 473 ml, lata 710 ml, botella 1 L) and by price per litre. The prices update every day on their own.

## How it works

| File | What it does |
|---|---|
| `index.html` | The page. It loads `prices.json`, and if it can't, it uses a built-in copy of the prices. |
| `prices.json` | Today's prices. The daily job rewrites it. |
| `manual-prices.json` | Prices you enter by hand, for stores that block automated reading. |
| `scripts/update-prices.mjs` | Collects the prices. It needs Node 20 or later and no packages. |
| `.github/workflows/update-prices.yml` | Runs the script every day at 07:00 Argentina time and commits `prices.json`. |

Source: [SuperPrecio](https://superprecio.ar/searchgrouped?city=C%C3%B3rdoba&search=heineken), a price comparator made in Córdoba. It reads branch prices for Córdoba from each chain's online store, and its robots.txt allows automated reading of its search pages. Chains with Heineken prices there: Carrefour, ChangoMás, Cordiez, Disco, Jumbo and Vea. Día has no stores in Córdoba.

La Anónima and PedidosYa Market block automated reading. PedidosYa prices can be entered by hand (see below).

If a source fails on a given day, the script keeps that source's previous prices and lists the failure in `failedSources`.

## Prices entered by hand

Some stores block automated reading, such as PedidosYa Market. Their prices go in `manual-prices.json`, which you can edit on GitHub with the pencil icon. Add one entry per size:

```json
{ "chain": "PedidosYa Market", "size": "710", "price": 5200, "listPrice": 6500, "promo": "20% off", "date": "2026-12-23",
  "url": "https://www.pedidosya.com.ar/restaurantes/cordoba/pedidosya-market-25-de-mayo-bb184a2a-707c-4e62-86e8-0003e06e57af-menu" }
```

- `size` is 330, 473, 710 or 1000.
- `listPrice`, `promo` and `url` are optional.
- `date` is the day you saw the price. The page shows it next to the price.

The prices appear on the site after the next daily run, or straight away if you run **Actions → Update prices**. Hand-entered prices don't update themselves, so refresh or delete them when they get old.

## Publish on GitHub Pages (free)

1. Create a **public** repository on GitHub, for example `precio-h-cba`. Don't add a README.
2. Push this folder to it, replacing `<your-user>` with your GitHub username:
   ```powershell
   git remote add origin https://github.com/<your-user>/precio-h-cba.git
   git push -u origin main
   ```
3. In the repo, go to **Settings → Pages** and set **Source** to *Deploy from a branch*, **main**, **/ (root)**.
4. Go to **Settings → Actions → General → Workflow permissions** and select **Read and write permissions**. This lets the daily job commit.
5. Go to **Actions → Update prices → Run workflow** to test it once.

The site will be at `https://<your-user>.github.io/precio-h-cba/`.

## Run locally

```powershell
node scripts/update-prices.mjs
```

```powershell
python -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly with a double-click shows the built-in prices instead of `prices.json`.

## When it breaks

- **SuperPrecio changes its pages.** The Action log will show `FAIL superprecio`. Fix the parsing in `scripts/update-prices.mjs`.
- **GitHub pauses the schedule.** It does this after 60 days with no activity in the repo. Re-enable it in the Actions tab.

## Keeping it low-risk

This is not legal advice. These are the precautions the site already takes:

- **Trademarks.** "Heineken" and the chain names appear only as plain text, to say which product and which store a price belongs to. The site has no logos or product photos, and the footer says it has no connection to Heineken or to any chain.
- **Alcohol.** The footer carries the warning "Beber con moderación. Prohibida su venta a menores de 18 años."
- **Accuracy.** The footer says prices are only a guide, that promos have conditions, and to check the price in the store.
- **Scraping.** The script reads only pages that robots.txt allows. It runs once a day, waits 2 seconds between requests, and identifies itself in its User-Agent, which includes the repo's URL so site owners can reach you.
- **Takedown.** On GitHub Pages the footer links to the repo's Issues page, so a brand or store can ask for a correction or removal. If anyone asks, remove the item.
- **Privacy.** The site collects no visitor data: no cookies, no analytics, no forms.
