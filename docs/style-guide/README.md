# Holistix Health ad style guide

Hunter picked the eight designs in [`references/`](references/) on 2026-11-25 as the look for every ad from now on. Use them for inspiration only: copy the layout and mood, never another brand's name or text.

## Never break these

1. **The Holistix Health logo is on every image.** Use the official logo asset from Canva (folder "Brand logos", asset `MAHUaRZ9GTo`). Never redraw it with AI and never use the illustrated apothecary picture (`MAHUatwMBPo`).
2. **`holistixhealth.ca` is written on every image**, large enough to read on a phone.
3. **Real product photos only**, from the product page on holistixhealth.ca. An AI image is fine for the background or props, never for a product. No made-up labels or garbled label text (reference 03, 04 and 08 show exactly this problem: do not copy it).
4. **Real prices only**, from `data/catalog.json` on the day. Show a "was" price only when the site shows a higher compare-at price.
5. **No template leftovers.** Delete every placeholder brand, name and URL (for example "Sweety's Spa", "reallygreatsite.com", "Medicube").
6. **Nothing overlaps.** Text never sits on top of the product, the logo, or other text. Check the exported thumbnail before queueing.
7. No medical claims, fake reviews, or fake app screens.

## The styles

Rotate through these so that no two posts in a row use the same one. `scripts/rotation.mjs` suggests the next one; record the style id in the queue file as `"style"`.

| Id | Reference | Layout | Good for |
| --- | --- | --- | --- |
| `split-panel` | [01](references/01-split-panel-headline-url.jpg) | Sage colour block on top with the URL and a 2-3 line headline; lifestyle photo band in the middle; two footer boxes (short slogan + "Visit us at holistixhealth.ca"). Logo in the top block. | Categories, brand messages |
| `hero-collage` | [02](references/02-hero-collage-logo-cta.jpg) | Big centred logo, serif headline ("Your wellness. Your way."), a line of categories, several real products arranged on a stone or wood surface, dark green pill button, URL under a thin rule. | Category and whole-store ads |
| `quote-over-product` | [03](references/03-quote-over-product.jpg) | Soft single-colour room (blush, sand or sage), a short quote in a warm serif at the top, one product standing in soft window light, price under it. Logo at the top, URL at the bottom. | Single skincare or self-care products |
| `framed-arch` | [04](references/04-framed-arch-photo.jpg) | Rounded card with a small category word at the top, a photo cropped in an arch shape, a large soft headline under it. Logo + URL in the bottom margin. | Self-care, bath, candles, crystals |
| `photo-band` | [05](references/05-photo-band-headline-footer.jpg) | Thin top bar with the logo, wide lifestyle photo, big light headline + subline, footer with a CTA on the left and holistixhealth.ca on the right. | Categories, seasonal themes |
| `sale-icons` | [06](references/06-sale-price-feature-icons.jpg) | Product large on one side on draped fabric with flowers; on the other side the product name, "SALE", the price, the struck-out "was" price, and 3 round feature icons with short labels; a two-line tagline. Logo + URL at the bottom. | Products that are on sale on the site |
| `flatlay-quote` | [07](references/07-flatlay-lifestyle-quote.jpg) | Top-down wood or linen flat lay with leaves and real products along one edge, sunlight shadows, a large serif statement and a short paragraph on the open side. Logo + URL in a corner. | Brand messages, herbal and wellness categories |
| `botanical-card` | [08](references/08-botanical-product-card.jpg) | Cream background, the product framed by dried botanicals on a torn-paper panel, product name in a green serif, one benefit line, price, then logo + URL. | Single products, especially bottles and jars |
| `how-to-guide` | (no reference; same palette) | Informational post. Calm cream or sage card, headline such as "How to use ..." or "3 ways to use ...", the real product photo on one side and 3 short numbered steps, uses or benefits on the other (one line each, taken from the product page), price under the product. Logo at the top, URL at the bottom. | The daily informational post |

## Colours and type

- Pastel and earthy: sage `#bfcca3`, muted green `#4e6b45`, cream `#f4efe6`, sand `#e9dfcf`, blush `#f3c6c6`, terracotta `#c0643b`, warm brown `#7a3e22`, a touch of gold.
- Warm serif display fonts for headlines; clean light sans for small labels. No plain black corporate type.
- Soft natural window light, plant shadows, linen, stone, wood.

## Products and categories

Hunter wants **every product on the site** to get a turn, and **category ads** too (for example Dog & Cat, Healthy Home, Skincare, Supplements, Teas, Wellness Tech, Saunas, Candles, Crystals, Swimwear).

- Aim for about 1 category ad for every 3 product ads.
- A category ad may show several real products from that category, links to the collection page (`holistixhealth.ca/collections/<handle>`), and needs no price.
- A product ad shows one product (carousels: one product per slide, 3 slides on a shared theme).
- Run `node scripts/rotation.mjs` to see which in-stock products and which collections have gone longest without an ad, and the next style to use. Add `"products"` (handles), `"collection"` (handle, for category ads) and `"style"` to every queue file so the rotation keeps track.

## The daily mix (Hunter, 2026-12-08: more carousels)

**5 posts a day**, every day, at these America/Toronto times. Since 2026-12-08 three of the five are carousels.

| Time | Post | Notes |
| --- | --- | --- |
| 09:00 | Carousel (product explainer) | One product, 3 slides: **What it does**, **How to use it**, **Why you'll love it**. |
| 12:00 | Esthetic post | One product or one category, in a rotating style like the recent posts. |
| 15:00 | Informational post | `how-to-guide` style: how to use a health product, its uses, or its benefits. |
| 18:00 | Carousel (theme) | 3 products on a shared theme, one per slide, each slide explaining that product. |
| 20:30 | Carousel (theme) | 3 products on a shared theme, one per slide, each slide explaining that product. |

### Carousel slides must inform, not just look nice

Every carousel slide carries a **short explanation** (2 to 3 lines, under about 20 words in all), taken only from the product page on holistixhealth.ca:

- **What it does**: one plain line ("Lightweight gel that cools and soothes after sun").
- **How to use it**: one line ("Smooth a thin layer on clean skin, morning and night").
- **Why buy it**: one line on the reason to choose it (ingredient, size, value, gift, guarantee), plus the real price.

A product explainer carousel splits these three across its three slides (slide 1 also shows the name and price, slide 3 ends with "Shop now"). A theme carousel puts all three short lines on each product's slide, with a headline on slide 1 naming the theme. On every slide: the Holistix logo, `holistixhealth.ca`, the real product photo, nothing overlapping, and no medical claims (no "cures", "treats", "prevents", "heals"). Add "SWIPE →" on slides 1 and 2. The post text repeats the key points in a short list, one line per slide.

- **Mix higher- and lower-priced items every day.** `scripts/rotation.mjs` splits products at $50 CAD. Across the day's posts use at least 2 higher-priced and 2 lower-priced products, and give each theme carousel at least one of each. Alternate the explainer carousel between a higher-priced product one day and a lower-priced one the next.
- The esthetic post may be a category ad (no price) about every other day; a theme carousel may also feature a category, one product per slide.
- The 4 non-informational posts use 4 different styles; `node scripts/rotation.mjs` prints the day's plan with styles assigned. Add `"kind"` (`esthetic`, `carousel` or `educational`) to every queue file, and `"carousel": "explainer"` or `"carousel": "theme"` to carousel queue files.
- Buffer's free plan holds 10 scheduled posts per channel, so the sender only sends posts due within 24 hours (at most 8 at 8 a day, 5 at 5 a day). The rest wait in `posts/queue/` for the next run (every 3 hours).

## Christmas sale season (Hunter, 2026-12-13): Dec 13 to Dec 28

From **Dec 13 through Dec 28** every day has **8 posts**, mostly carousels, spread evenly across the day. On Dec 29 the normal 5-post mix above comes back (`scripts/rotation.mjs` switches by date; `--date YYYY-MM-DD` plans a given day).

| Time | Post | Notes |
| --- | --- | --- |
| 07:00 | Carousel (explainer) | One sale or gift product: what it does / how to use it / why buy, with the real price (and "was" price if the site shows one). |
| 09:00 | Holiday sale post | One product, big real price, festive scene. |
| 11:00 | Carousel (gift guide) | 3 products on a theme, one per slide, each with what / how / why + price; mix higher and lower prices. |
| 13:00 | Informational post | Festive `how-to-guide`: how to use, uses or benefits of a health product; no medical claims. |
| 15:00 | Carousel (explainer) | One product, the other price tier from 07:00. |
| 17:00 | Holiday sale post | One product, or a gift category ad (stocking stuffers, gifts for her, him, pets, home). |
| 19:00 | Carousel (gift guide) | 3 products on a theme, one per slide. |
| 21:00 | Carousel (explainer) | One product. |

**Look:** bursting with Christmas. Stockings hung over a fireplace, gingerbread, Santa hats, snow, fairy lights, pine, wrapped gifts; reds, deep greens, gold and cream. AI is fine for that background and props only: the product is always the real photo from the site.

**Sale and product focused:** lead with products the site shows on sale (`rotation.mjs` lists them, biggest saving first) and real gift picks. Headlines such as "Holiday Sale", "Gift it", "Stocking stuffer", "Under $30". Never invent a discount: show a "was" price only when the site shows one.

**Carousels inform:** each slide explains the product in short lines (what it does, how to use it, its benefits, why buy). The **last slide always carries the Holistix logo and holistixhealth.ca** prominently with "SHOP NOW" (every other slide keeps them too, as on every image).

Captions: festive and sale-led, price, "Fast shipping + 30-day money-back guarantee.", "Shop now 👉 holistixhealth.ca", hashtags incl. #HolistixHealth #HolidaySale #GiftIdeas #HealEvolveThrive. Add `"holiday": true` to these queue files.
