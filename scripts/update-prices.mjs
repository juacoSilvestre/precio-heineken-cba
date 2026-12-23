// Collects current Heineken prices for supermarket chains in Córdoba and writes prices.json.
// Source: superprecio.ar, which publishes branch prices for Córdoba from each chain's online store.
// Runs on Node 20+ with no dependencies: `node scripts/update-prices.mjs`

import { readFile, writeFile } from 'node:fs/promises';

const OUT = new URL('../prices.json', import.meta.url);
// Identify ourselves honestly. Set PRICE_BOT_CONTACT (e.g. your repo URL) so site owners can reach you.
const UA = `precio-h-cba/1.0 (daily price check, once a day${process.env.PRICE_BOT_CONTACT ? '; ' + process.env.PRICE_BOT_CONTACT : ''})`;

// Superprecio (superprecio.ar) compares branch prices in Córdoba and its robots.txt
// allows automated reading of /searchgrouped. One request per day.
const SEARCH_URL = 'https://superprecio.ar/searchgrouped?city=C%C3%B3rdoba&search=heineken';

// Superprecio market name -> name shown on the page.
const CHAINS = { ChangoMas: 'ChangoMás' };

async function get(url, extraHeaders = {}) {
  const res = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'es-AR', ...extraHeaders } });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.text();
}

// Size in ml from a product title, or null for anything that isn't a single regular Heineken.
function sizeOf(title) {
  const t = title.toLowerCase();
  if (!t.includes('heineken') || /sin alcohol|cero|0[,.]0|\bx\s*\d+\s*un|pack|six/.test(t)) return null;
  if (/\b710\b/.test(t)) return '710';
  if (/\b47[35]\b/.test(t)) return '473';
  if (/\b330\b/.test(t)) return '330';
  if (/\b1\s*(l|lt|lts|litro)\b|\b1000\b/.test(t)) return '1000';
  return null;
}

// Each product card carries <script type="application/json" data-sp2d-datos> with every chain's price.
async function superprecio() {
  const html = await get(SEARCH_URL);
  const best = {};
  for (const m of html.matchAll(/<script type="application\/json" data-sp2d-datos>([\s\S]*?)<\/script>/g)) {
    let d; try { d = JSON.parse(m[1]); } catch { continue; }
    const size = sizeOf(d.titulo ?? '');
    if (!size) continue;
    for (const v of Object.values(d.detalles ?? {})) {
      const price = Math.round(Number(v.precioCrudo));
      if (!(price > 0) || !v.mercado) continue;
      const chain = CHAINS[v.mercado] ?? v.mercado;
      const key = size + '|' + chain;
      // A size can have two products (e.g. returnable and non-returnable 330 ml): keep the cheaper.
      if (best[key] && best[key].price <= price) continue;
      best[key] = { size, chain, price, listPrice: price, promo: '',
        url: `https://superprecio.ar/searchgrouped?search=${encodeURIComponent(d.barcode ?? '')}`,
        product: String(d.titulo), checkedAt: new Date().toISOString(), source: 'superprecio' };
    }
  }
  return Object.values(best);
}

const previous = await readFile(OUT, 'utf8').then(JSON.parse).catch(() => ({ items: [] }));
const jobs = [
  { key: 'superprecio', run: superprecio, keep: it => it.source === 'superprecio' },
];

const items = [], failed = [];
for (const job of jobs) {
  try {
    const got = await job.run();
    if (!got.length) throw new Error('no prices found');
    items.push(...got);
    console.log(`ok   ${job.key}: ${got.length} prices`);
  } catch (e) {
    // Keep yesterday's prices for this source rather than dropping them.
    const old = previous.items.filter(job.keep);
    items.push(...old);
    failed.push(job.key);
    console.warn(`FAIL ${job.key}: ${e.message} (kept ${old.length} previous prices)`);
  }
}

if (failed.length === jobs.length) {
  console.error('Every source failed; prices.json left unchanged.');
  process.exit(1);
}

// Prices entered by hand (stores that block automated reading, such as PedidosYa Market).
const MANUAL = new URL('../manual-prices.json', import.meta.url);
const SIZES = ['330', '473', '710', '1000'];
try {
  const manual = JSON.parse(await readFile(MANUAL, 'utf8'));
  let n = 0;
  for (const m of manual.items ?? []) {
    const size = String(m.size), price = Number(m.price), list = Number(m.listPrice || m.price);
    if (!SIZES.includes(size) || !(price > 0) || !m.chain || !m.date) { console.warn('skip manual item', m); continue; }
    items.push({ size, chain: String(m.chain), price, listPrice: Math.max(list, price), promo: String(m.promo || ''),
      url: String(m.url || ''), checkedAt: new Date(m.date + 'T12:00:00-03:00').toISOString(), source: 'manual' });
    n++;
  }
  console.log(`ok   manual: ${n} prices`);
} catch (e) {
  if (e.code !== 'ENOENT') console.warn(`FAIL manual-prices.json: ${e.message}`);
}

items.sort((a, b) => Number(a.size) - Number(b.size) || a.price - b.price);
const out = { updatedAt: new Date().toISOString(), failedSources: failed, items };
await writeFile(OUT, JSON.stringify(out, null, 2) + '\n');
console.log(`Wrote ${items.length} prices to prices.json`);
