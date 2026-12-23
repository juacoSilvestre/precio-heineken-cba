// Collects current Heineken prices for supermarket chains in Córdoba and writes prices.json.
// Source: pricely.ar, which publishes prices from each chain's online store.
// Runs on Node 20+ with no dependencies: `node scripts/update-prices.mjs`

import { readFile, writeFile } from 'node:fs/promises';

const OUT = new URL('../prices.json', import.meta.url);
// Identify ourselves honestly. Set PRICE_BOT_CONTACT (e.g. your repo URL) so site owners can reach you.
const UA = `precio-h-cba/1.0 (daily price check, once a day${process.env.PRICE_BOT_CONTACT ? '; ' + process.env.PRICE_BOT_CONTACT : ''})`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Heineken products on pricely.ar, by size (ml).
const PRICELY = {
  '330': '7793147009137',  // porrón 330 cc
  '473': '7793147009199',  // lata 473 cc
  '710': '7793147571283',  // lata 710 cc
  '1000': '7793147000899', // botella 1 L
};

// Pricely market name -> name shown on the page. Chains not listed here
// (Coto, Toledo, SuperUno...) have no stores in Córdoba and are skipped.
const CHAINS = {
  Carrefour: 'Carrefour',
  Cordiez: 'Cordiez',
  Dia: 'Día',
  Disco: 'Disco',
  Jumbo: 'Jumbo',
  Vea: 'Vea',
  MasOnline: 'ChangoMás',
  Libertad: 'Libertad',
};

async function get(url, extraHeaders = {}) {
  const res = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'es-AR', ...extraHeaders } });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.text();
}

// Read the JSON object that starts at text[start] ("{"), respecting strings.
function readObject(text, start) {
  let depth = 0, inStr = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (c === '\\') i++;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return JSON.parse(text.slice(start, i + 1));
  }
  throw new Error('unterminated object');
}

// Pricely is a Next.js page: the price data sits in self.__next_f.push([1,"..."]) strings.
async function pricely(size, ean) {
  await sleep(2000);
  const html = await get(`https://pricely.ar/product/${ean}`);
  const chunks = [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)]
    .map(m => JSON.parse(m[1])).join('');
  const at = chunks.indexOf('"markets":{');
  if (at < 0) throw new Error(`no markets for ${ean}`);
  const markets = readObject(chunks, at + '"markets":'.length);
  const items = [];
  for (const [market, m] of Object.entries(markets)) {
    const chain = CHAINS[market];
    if (!chain) continue;
    if (!(m.price > 0)) continue;
    const promo = m.discountPrice > 0 && m.discountPrice < m.price;
    items.push({
      size, chain,
      price: promo ? m.discountPrice : m.price,
      listPrice: m.price,
      promo: promo ? (m.discountDetails || 'Oferta') : '',
      url: m.url || `https://pricely.ar/product/${ean}`,
      checkedAt: m.updatedAt || null,
      source: 'pricely',
    });
  }
  return items;
}

// La Anónima is not collected automatically: its robots.txt disallows the
// search pages and its product pages refuse automated requests (HTTP 403).

const previous = await readFile(OUT, 'utf8').then(JSON.parse).catch(() => ({ items: [] }));
const jobs = [
  ...Object.entries(PRICELY).map(([size, ean]) => ({ key: `pricely:${size}`, run: () => pricely(size, ean), keep: it => it.source === 'pricely' && it.size === size })),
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

items.sort((a, b) => Number(a.size) - Number(b.size) || a.price - b.price);
const out = { updatedAt: new Date().toISOString(), failedSources: failed, items };
await writeFile(OUT, JSON.stringify(out, null, 2) + '\n');
console.log(`Wrote ${items.length} prices to prices.json`);
