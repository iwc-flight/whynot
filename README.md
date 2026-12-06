# IWC Schaffhausen — WHY NOT? Global Flight

A concept experience for the IWC “WHY NOT?” campaign — *The world is yours to explore.*
A slowly turning, photographic Earth carries every verified IWC boutique; a folded
white paper airplane flies great‑circle routes between them.

> Concept work, not an official IWC property. Boutique data comes from IWC’s own
> store locator (see below); no IWC product photography or campaign media is used.
> The IWC logo in `public/images/iwc-logo.webp` was supplied by the project owner.

## Run it

Requires Node 18+ (tested with Node 26).

```bash
npm install
npm run dev        # http://127.0.0.1:5180
npm run build      # production build in dist/
npm run preview    # serve the production build at http://127.0.0.1:5181
```

## What you can do

| Interaction | How |
| --- | --- |
| Rotate / zoom | Drag; scroll wheel or pinch. Auto‑rotation pauses while you interact and resumes after ~2.5 s, unless a boutique is open. |
| Hover a boutique | Label: IWC BOUTIQUE / CITY / COUNTRY. Markers on the far side of the Earth are hidden and can’t be picked. |
| Select a boutique | Click a marker, a search result or a campaign‑route stop. The camera eases to it, the marker turns `#FF5A1F`, the plane diverts there and circles it, and the panel opens. Close with × or Esc. |
| Search | BOUTIQUES (nav), GLOBAL BOUTIQUES (bottom left) or the hero button. Matches boutique name, city, country, country code and address, accent‑insensitive. Enter picks the first result. |
| Region filter | ALL / AMERICAS / EUROPE / ASIA PACIFIC / MIDDLE EAST / OTHER (only regions that have data). Turns the globe to the region and dims other markers. |
| PILOT MODE | Fly the plane yourself (mouse or thumb sticks). It starts at a slow cruise (about 0.6×) so boutiques are easy to reach; scroll or Q / E to change speed. Exit with the same button, EXPLORE THE WORLD or Esc. |
| EXPLORE THE WORLD | Back to the home composition with manual rotation. |
| Pause / Reset | Pause or resume the flight; reset the camera, filters and panels. |

Reduced motion (`prefers-reduced-motion`) skips the intro, auto‑rotation and pulsing, makes
camera moves instant and slows the plane. Low‑power devices get a lower pixel ratio, no
MSAA and a lighter globe mesh; `PerformanceMonitor` drops the pixel ratio further if frames suffer.

## Boutique data — sources and limits

`src/data/boutiques.json` holds **173 records**, every one listed as `type: "boutique"` in
IWC’s official store locator at <https://www.iwc.com/us-en/find-a-store>, checked
**19 November 2026**. Authorized retailers, authorized service centres and
“retailer + service centre” partners, which the same locator lists separately, were
**excluded**.

How it was gathered: iwc.com refuses scripted requests (HTTP 403 from its CDN, robots.txt
included), so nothing was scraped from outside. The locator page was opened in a normal
browser and the same JSON endpoint the page itself calls
(`/us-en/api/search/store/locator?lat=…&lng=…&distance=…`) was queried from that page
across overlapping regional windows, in small spaced batches (each response is capped at
200 stores, so the world was tiled; about 220 requests over three passes). All three passes
returned the same 173 boutiques. The rows were transcribed into
`scripts/raw/iwc-boutiques-rows.json` and checked byte‑for‑byte against the browser copy
with a SHA‑256 hash (`badabc8ab4e3…5747454733`).

Every field in the app is copied from the locator or derived mechanically from it:

| Field | Origin |
| --- | --- |
| `name`, `address`, `city`, `country`, `countryCode`, `lat`, `lng` | Locator record (whitespace tidied) |
| `url` | Locator `permalink` (official `iwc.com/us-en/boutiques/…` page) |
| `directionsUrl` | Google Maps directions to the locator’s coordinates (same form the locator uses) |
| `label` | The part of the official name after “IWC Schaffhausen Boutique –” |
| `category` | `flagship-boutique` if the official name says “Flagship”, `manufacture` for the IWC Manufakturzentrum, else `boutique` |
| `region` | Country‑code lookup in `scripts/build-boutiques.mjs` |
| `imageUrl` | Always `null` for now. The boutique pages checked on iwc.com (Mall of the Emirates, New York flagship, the find-a-store page; 2026-11-29) show a map but no storefront photo. Set it (plus optional `imageCredit`) per boutique and the panel shows the photo under the location |

The six campaign‑route boutiques supplied with the brief were all confirmed exactly:
Zurich (Bahnhofstrasse 61), The Dubai Mall (Main Entrance, Ground Floor), Shanghai Flagship
(1181 Nanjing West Road), Beverly Hills Flagship (329 North Rodeo Drive), New York Flagship
(645 Madison Avenue), and Paris Flagship L’Appartement (73 Avenue des Champs‑Élysées).

**Limits — please read:**
- This is a snapshot, not a live feed, and **not guaranteed complete**. Boutiques open,
  move and close; the locator may also hold records the regional sampling missed.
- “Boutique” is IWC’s own classification. Some are shop‑in‑shops or partner‑operated
  (e.g. “Watches of Switzerland Flagship”, “Paul Sheeran Jewellers”); they are shown because
  IWC lists them as boutiques. The IWC Manufakturzentrum (Schaffhausen) is listed by the
  locator as a boutique and is labelled MANUFACTURE here.
- City and country names are kept as the locator spells them (e.g. “Milano”, “Geneve”,
  “Taiwan China”).
- Opening hours and services are deliberately not shown; the panel links to the official page.

### Updating the data

1. Open <https://www.iwc.com/us-en/find-a-store> in a normal browser (respect the site;
   don’t script requests against it).
2. In the browser console on that page, query the locator for overlapping regions and keep
   only `type === "boutique"` records, then export rows in the form
   `[id, name, fullAddress, city, country, countryCode, lat, lng, permalinkPathAfter "/us-en/boutiques/"]`.
   Example for one region:
   ```js
   const r = await fetch('/us-en/api/search/store/locator?lat=47&lng=8&distance=1000&boutiqueOnly=true&boundsChanged=true');
   (await r.json()).data.filter(s => s.type === 'boutique');
   ```
   If a response returns 200 stores, it was capped — split that region into smaller windows.
3. Save the rows to `scripts/raw/iwc-boutiques-rows.json`, set `RETRIEVED` in
   `scripts/build-boutiques.mjs`, then run `npm run data:build`.
4. To add a record by hand, take it from that boutique’s official iwc.com page — never from
   third‑party directories — and keep the same fields.

## Storefront photos (Google Street View)

The boutique panel shows a photo under the city and country:

1. A supplied `imageUrl` (with optional `imageCredit`) in `boutiques.json` always wins.
2. Otherwise, if a Google Maps key is set, Street View shows the nearest outdoor panorama
   turned toward the boutique. A free metadata check runs first; places without coverage
   show nothing. Inside malls it shows the street outside, and it may not frame the shop.

To turn it on:

1. In Google Cloud Console, create a project, enable billing (Google includes a monthly
   free allowance) and enable the **Street View Static API**.
2. Create an API key and restrict it to **HTTP referrers** `http://127.0.0.1:5180/*`,
   `http://localhost:5180/*` (and your Wi-Fi address for phone testing), and to the
   Street View Static API only. The key is visible in the browser, so the restriction matters.
3. Copy `.env.example` to `.env.local` and paste the key after `VITE_GOOGLE_MAPS_KEY=`.
4. Restart `npm run dev` (Vite reads `.env.local` only at start-up).

Keep the "Imagery © Google" credit visible, as Google's terms require.

## Campaign extensions

The boutique panel is built to take real campaign media but shows
nothing invented. Add content per boutique id in `src/data/campaign.json`:

```json
{
  "1887": {
    "video": { "src": "/media/zurich.mp4", "poster": "/media/zurich.jpg", "captions": "/media/zurich.vtt" },
    "installationPhotos": [{ "src": "/images/zurich-1.jpg", "alt": "…", "credit": "Photo: …" }],
    "story": "One or two lines of approved copy.",
    "links": [{ "label": "WATCH THE FILM", "href": "https://…" }]
  }
}
```

Every key is optional; a section only renders when its content exists. Put files in
`public/media` or `public/images` and only use material you have rights to.

## Assets and credits

- **Earth imagery** — NASA Visible Earth “Blue Marble” (day) and NASA Earth Observatory
  “Black Marble” city lights (night). NASA imagery is public domain; credit:
  “NASA Visible Earth / NASA Earth Observatory”. The 4096×2048 copies in
  `public/textures/` come from the example images of the MIT‑licensed
  [`three-globe`](https://github.com/vasturiano/three-globe) package (v2.31.0), because NASA’s
  servers were unreachable from the build machine; for a production release, re-download
  them from visibleearth.nasa.gov / earthobservatory.nasa.gov. No other texture is used:
  the ocean mask is computed from the Blue Marble colours in the shader, which also
  desaturates land, pushes oceans toward navy and adds the atmosphere.
- **Typography** — Helvetica Neue LT Std is used only if installed on the viewer’s machine
  (`local()` in CSS); the font files are not shipped. Fallback: Helvetica Neue → Helvetica → Arial.
- **Fun facts** — the bold fact in each boutique panel comes from `src/data/funFacts.js`: one
  moment of human achievement per city (flight, exploration, engineering, precision), with a
  country fallback for the rest. Widely documented general history written for this concept;
  it never names the brand and is not supplied by IWC. Check them before publishing.
- **Plane materials** — the five case finishes in the material picker (Lake Tahoe, Ceratanium®,
  Titanium, Woodland, Mojave Desert) are colours matched by eye to reference photos, listed in
  `src/data/materials.js`. They are approximations for this concept, not official IWC values, and
  no product photography is used.
- **Headline** — “WHY NOT.” is set in MCKL Owners Medium, also via `local()` only. The installed copy
  is the MCKL trial, whose licence allows mock-ups and student projects but not webfont use or
  public release; buy an Owners licence at mckltype.com before publishing. Without it installed, the
  headline falls back to Helvetica Neue Medium.
- **Logo** — supplied by the project owner; shown in white via a CSS filter.
- **Libraries** — React, Three.js, React Three Fiber, Drei, Zustand, Vite (all MIT).

## Structure

```
src/
  main.jsx, App.jsx, store.js           app shell + shared state (zustand)
  components/
    Scene.jsx                           <Canvas>, lights, performance fallback
    CameraRig.jsx                       orbit, eased fly‑to, inertia, pinch, follow cam, composition offsets
    Globe.jsx                           Earth shader, atmosphere, graticule, orbital rings
    BoutiqueMarkers.jsx                 instanced pulsing markers, hit‑testing, hover label
    PaperAirplane.jsx                   folded‑paper geometry + flight controller (route, divert, hold, bank)
    FlightTrail.jsx                     fading wake + dashed planned route
    BoutiquePanel.jsx                   side panel / mobile bottom sheet
    BoutiqueSearch.jsx                  instant search + region filters
    Navigation.jsx, Hero.jsx, GlobeControls.jsx
  utils/coordinates.js, flightPaths.js, device.js
  data/boutiques.json, campaign.json
scripts/build-boutiques.mjs, raw/       data pipeline
public/textures, public/images
```
