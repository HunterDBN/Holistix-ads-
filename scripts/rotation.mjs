#!/usr/bin/env node
// Suggests what the next ads should feature, so every product and category on
// holistixhealth.ca gets a turn and the styles in docs/style-guide rotate.
//
//   node scripts/rotation.mjs            daily plan (5 posts; 8 in Christmas season Dec 13-28), next products, collections, styles
//   node scripts/rotation.mjs --date 2026-12-16   plan for that day
//   node scripts/rotation.mjs --json     same, as JSON
//   node scripts/rotation.mjs -n 20      more product suggestions
//
// Reads data/catalog.json and data/collections.json (written by the "Store -
// snapshot catalog" workflow) and every post in posts/queue, posts/scheduled
// and posts/failed. A post counts for a product when its "products" list holds
// the product handle (older posts without it are matched on the title in the
// text), and for a collection when its "collection" field holds the handle.

import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const STYLES = [
  "quote-over-product",
  "split-panel",
  "sale-icons",
  "framed-arch",
  "hero-collage",
  "botanical-card",
  "photo-band",
  "flatlay-quote",
];
// The daily informational post uses its own layout (see docs/style-guide).
const EDU_STYLE = "how-to-guide";
// Price split for mixing higher- and lower-priced items in every day's posts (CAD).
const HIGHER_PRICE = Number(process.env.HIGHER_PRICE || 50);
const tier = (price) => (Number(price) >= HIGHER_PRICE ? "higher" : "lower");
// Hunter's daily mix (2026-12-08, more carousels): 5 posts at these America/Toronto times.
// Every carousel slide explains the product: what it does, how to use it, why buy it.
const DAILY_PLAN = [
  { time: "09:00", kind: "carousel", carousel: "explainer", note: "1 product, 3 slides: what it does / how to use it / why you'll love it" },
  { time: "12:00", kind: "esthetic", note: "single product or category, esthetic style" },
  { time: "15:00", kind: "educational", note: "how to use / uses / benefits of one health product, no medical claims" },
  { time: "18:00", kind: "carousel", carousel: "theme", note: "3 products on a theme, each slide: what it does + how to use + why buy; mix higher + lower prices" },
  { time: "20:30", kind: "carousel", carousel: "theme", note: "3 products on a theme, each slide: what it does + how to use + why buy; mix higher + lower prices" },
];
// Hunter, 2026-12-13: Christmas sale season. From Dec 13 to Dec 28 every day has 8
// posts, mostly carousels, spread evenly from 07:00 to 21:00 (America/Toronto), with a
// festive look (stockings over the fireplace, gingerbread, Santa hats, snow). After
// Dec 28 the normal DAILY_PLAN above comes back on its own.
const HOLIDAY_FROM = "2026-12-13";
const HOLIDAY_UNTIL = "2026-12-28";
const HOLIDAY_PLAN = [
  { time: "07:00", kind: "carousel", carousel: "explainer", note: "1 sale/gift product, 3 slides: what it does / how to use it / why buy (price, was-price if the site shows one)" },
  { time: "09:00", kind: "esthetic", note: "holiday sale post: one product, big real price (+ was-price), festive scene" },
  { time: "11:00", kind: "carousel", carousel: "theme", note: "gift guide: 3 products on a theme, each slide what / how / why + price; mix higher + lower" },
  { time: "13:00", kind: "educational", note: "festive how-to / uses / benefits of one health product, no medical claims" },
  { time: "15:00", kind: "carousel", carousel: "explainer", note: "1 product, 3 slides: what it does / how to use it / why buy; other price tier than 07:00" },
  { time: "17:00", kind: "esthetic", note: "holiday sale post or gift category ad (stocking stuffers, gifts for her/him/pets)" },
  { time: "19:00", kind: "carousel", carousel: "theme", note: "gift guide: 3 products on a theme, each slide what / how / why + price; mix higher + lower" },
  { time: "21:00", kind: "carousel", carousel: "explainer", note: "1 product, 3 slides: what it does / how to use it / why buy" },
];
// The day being planned: --date YYYY-MM-DD, else today in Toronto.
const dIdx = process.argv.indexOf("--date");
const planDate = dIdx >= 0 ? process.argv[dIdx + 1] : new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const holiday = planDate >= HOLIDAY_FROM && planDate <= HOLIDAY_UNTIL;
const PLAN = holiday ? HOLIDAY_PLAN : DAILY_PLAN;
// Store collections that are not real shopping categories.
const SKIP_COLLECTIONS = /^(all|frontpage|home-page|featured|best-?sellers?|new-arrivals?|sale|coming-soon)$/i;

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const nIdx = args.indexOf("-n");
const N = nIdx >= 0 ? Number(args[nIdx + 1]) || 16 : 16;

const readJson = (p, fallback) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : fallback);
const catalog = readJson(join(ROOT, "data/catalog.json"), []);
const collections = readJson(join(ROOT, "data/collections.json"), []);

const posts = [];
for (const dir of ["queue", "scheduled", "failed"]) {
  const d = join(ROOT, "posts", dir);
  if (!existsSync(d)) continue;
  for (const f of readdirSync(d).filter((f) => f.endsWith(".json"))) {
    try {
      const p = JSON.parse(readFileSync(join(d, f), "utf8"));
      const date = p.dueAt || f.slice(0, 10);
      posts.push({ ...p, file: f, date });
    } catch {}
  }
}
// One entry per ad (facebook and tiktok copies share a slug).
const ads = new Map();
for (const p of posts) {
  const slug = p.file.replace(/-(facebook|tiktok|instagram|twitter|x)\.json$/, "");
  if (!ads.has(slug) || ads.get(slug).date < p.date) ads.set(slug, p);
}
const history = [...ads.values()].sort((a, b) => a.date.localeCompare(b.date));

const lastUsedProduct = new Map();
const lastUsedCollection = new Map();
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
for (const ad of history) {
  for (const h of ad.products || []) lastUsedProduct.set(h, ad.date);
  if (ad.collection) lastUsedCollection.set(ad.collection, ad.date);
}
// Older posts have no "products" field: match product titles in the copy.
const legacy = history.filter((a) => !a.products);
if (legacy.length) {
  for (const p of catalog) {
    const t = norm(p.title);
    if (t.length < 8) continue;
    for (const ad of legacy) if (norm(ad.text || "").includes(t)) lastUsedProduct.set(p.handle, ad.date);
  }
}

// Products: in stock, with a photo and a price. Never-advertised first, then the
// longest since their last ad, taking turns across product types for variety.
// Halloween items only in September and October.
const month = new Date().getMonth() + 1;
const offSeason = (p) => month !== 9 && month !== 10 && /hallowe?en/i.test(`${p.title} ${p.type} ${(p.tags || []).join(" ")}`);
const eligible = catalog.filter((p) => p.available && p.images?.length && Number(p.price) > 0 && !/coming soon/i.test(p.type || "") && !offSeason(p));
// Good subjects for the daily informational post: health and self-care products.
const HEALTH = /supplement|vitamin|protein|magnesium|creatine|greens|electrolyte|hydration|tea|herb|tincture|essential oil|serum|cream|balm|butter|skin|collagen|sauna|massag|red light|wellness|health|sleep|digest|immun/i;
const byType = new Map();
for (const p of eligible) {
  const t = p.type || "Other";
  if (!byType.has(t)) byType.set(t, []);
  byType.get(t).push(p);
}
const key = (p) => lastUsedProduct.get(p.handle) || "";
for (const list of byType.values()) list.sort((a, b) => key(a).localeCompare(key(b)));
const types = [...byType.keys()].sort((a, b) => key(byType.get(a)[0]).localeCompare(key(byType.get(b)[0])) || Math.random() - 0.5);
const productPicks = [];
for (let round = 0; productPicks.length < N && round < 50; round++) {
  for (const t of types) {
    const p = byType.get(t)[round];
    if (p && productPicks.length < N) productPicks.push(p);
  }
}

const recentCut = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
const eduPicks = eligible
  .filter((p) => HEALTH.test(`${p.title} ${p.type} ${(p.tags || []).join(" ")}`) && (key(p) || "") < recentCut)
  .sort((a, b) => key(a).localeCompare(key(b)))
  .slice(0, 6);

const collectionPicks = collections
  .filter((c) => !SKIP_COLLECTIONS.test(c.handle) && (c.products_count ?? 1) > 0 && !offSeason({ title: c.title, type: c.handle }))
  .sort((a, b) => (lastUsedCollection.get(a.handle) || "").localeCompare(lastUsedCollection.get(b.handle) || ""))
  .slice(0, 6);

const recentStyles = history.filter((a) => a.style).map((a) => a.style);
const last = recentStyles.at(-1);
const start = last && STYLES.includes(last) ? (STYLES.indexOf(last) + 1) % STYLES.length : 0;
const nonEdu = PLAN.filter((s) => s.kind !== "educational").length;
const nextStyles = [...Array(nonEdu).keys()].map((i) => STYLES[(start + i) % STYLES.length]);
const lastEdu = history.filter((a) => a.kind === "educational" || a.style === EDU_STYLE).at(-1)?.date || null;
// Assign the rotating styles to the esthetic and carousel slots; the informational slot uses EDU_STYLE.
let si = 0;
const dailyPlan = PLAN.map((slot) => ({ ...slot, style: slot.kind === "educational" ? EDU_STYLE : nextStyles[si++] }));

const toOut = (p) => ({
  handle: p.handle, title: p.title, type: p.type, price: p.price, tier: tier(p.price),
  compareAt: Number(p.compareAt) > Number(p.price) ? p.compareAt : null,
  lastAd: lastUsedProduct.get(p.handle) || null,
  url: `https://holistixhealth.ca/products/${p.handle}`, image: p.images[0],
});
const products = productPicks.map(toOut);
// Items that don't fit a wellness holiday sale feed (collectible cases, costumes, swimwear in winter).
const OFF_BRAND = /star wars|evoretro|cosplay|costume|lingerie|swimsuit|swimwear|bikini|camera/i;
// Products on sale on the site (compare-at above price), biggest saving first: lead with these in holiday season.
const onSale = eligible
  .filter((p) => Number(p.compareAt) > Number(p.price) && (key(p) || "") < recentCut && !OFF_BRAND.test(`${p.title} ${p.type}`))
  .sort((a, b) => (Number(b.compareAt) - Number(b.price)) / Number(b.compareAt) - (Number(a.compareAt) - Number(a.price)) / Number(a.compareAt))
  .slice(0, 12)
  .map(toOut);
const out = {
  planDate,
  holiday,
  dailyPlan,
  onSale,
  higherPriceFrom: HIGHER_PRICE,
  lastEducational: lastEdu,
  nextStyles,
  recentStyles: recentStyles.slice(-8),
  products,
  educational: eduPicks.map(toOut),
  higherPriced: products.filter((p) => p.tier === "higher"),
  lowerPriced: products.filter((p) => p.tier === "lower"),
  collections: collectionPicks.map((c) => ({
    handle: c.handle, title: c.title, products: c.products_count ?? null,
    lastAd: lastUsedCollection.get(c.handle) || null,
    url: `https://holistixhealth.ca/collections/${c.handle}`, image: c.image || null,
  })),
  coverage: { inStockProducts: eligible.length, advertised: eligible.filter((p) => lastUsedProduct.has(p.handle)).length },
};

if (asJson) console.log(JSON.stringify(out, null, 2));
else {
  console.log(`Daily plan for ${planDate} (${PLAN.length} posts, America/Toronto)${holiday ? ", CHRISTMAS SALE season (until " + HOLIDAY_UNTIL + ")" : ""}:`);
  for (const s of dailyPlan) console.log(`  ${s.time}  ${(s.kind + (s.carousel ? ` (${s.carousel})` : "")).padEnd(22)} style ${s.style.padEnd(18)} ${s.note}`);
  console.log(`Mix higher-priced ($${HIGHER_PRICE}+) and lower-priced items every day: at least 2 of each across the day, and each theme carousel has both.`);
  console.log("Every carousel slide: short what it does / how to use / why buy, logo + holistixhealth.ca, no medical claims.\n");
  if (holiday) {
    console.log("Holiday look: Christmas scene behind the real product (stockings over the fireplace, gingerbread, Santa hats, snow, fairy lights, red/green/gold + cream). Sale and product focused; real prices only.\n");
    console.log("On sale on the site now (lead with these):");
    for (const p of onSale) console.log(`    ${p.title} $${p.price} (was $${p.compareAt}) [${p.tier}]  last ad: ${p.lastAd || "never"}  ${p.url}`);
    console.log("");
  }
  console.log(`Next styles: ${nextStyles.join(", ")}`);
  console.log(`Coverage: ${out.coverage.advertised} of ${out.coverage.inStockProducts} in-stock products have had an ad\n`);
  console.log("Products to feature next:");
  for (const t of ["higher", "lower"]) {
    console.log(`  ${t === "higher" ? `Higher-priced ($${HIGHER_PRICE}+)` : `Lower-priced (under $${HIGHER_PRICE})`}:`);
    for (const p of products.filter((p) => p.tier === t)) console.log(`    ${p.title} [${p.type || "-"}] $${p.price}${p.compareAt ? ` (was $${p.compareAt})` : ""}  last ad: ${p.lastAd || "never"}  ${p.url}`);
  }
  console.log("\nFor the informational post (how to use, uses, benefits):");
  for (const p of out.educational) console.log(`    ${p.title} [${p.type || "-"}] $${p.price} (${p.tier})  last ad: ${p.lastAd || "never"}  ${p.url}`);
  console.log("\nCategories to feature next:");
  if (!out.collections.length) console.log("  (no data/collections.json yet: run the Store - snapshot catalog workflow)");
  for (const c of out.collections) console.log(`  ${c.title} (${c.products ?? "?"} products)  last ad: ${c.lastAd || "never"}  ${c.url}`);
}
