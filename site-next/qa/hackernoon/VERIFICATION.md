# HackerNoon integration: November 17, 2026

## Batch 1: preservation and sources — PASS

- Preserved original site-next source in `artifacts/backups/site-next-before-hackernoon-20261117.tar.gz` at workspace root. Existing root website remains untouched.
- Installed official pinned packages: HackerNoon 1.1.0 and Lucide 1.74.0.
- Downloaded the Font 2.0 ZIP from the official typography page, not a font mirror.

## Batch 2: font and attribution — PASS

- Official ZIP contains TTF and OTF, no standalone license text.
- Both fonts: family HackerNoon V2, version 001.002, 101 mapped characters, OS/2 fsType=0 (installable embedding).
- Official page explicitly credits Kien Dao/HackerNoon and states “Free for all.” This grant and embedding metadata are the basis for embedding; no OFL/MIT/CC license is invented for this font.
- Converted TTF to WOFF2 using FontTools 4.60.2/Brotli 1.2.1; cmap unchanged. Original files, page evidence, conversion details and SHA-256 records preserved in vendor/hackernoon-font.
- CC BY 4.0 icon attribution and modification notice shipped publicly at /credits/. Full CC BY, Lucide/Feather, repository MIT and Geist OFL texts preserved and included on credits page.

## Batch 3: official geometry — PASS

- 282 gallery asset checksums match files in official packages: 248 HackerNoon regular and 34 Lucide line.
- 48 stable website icon IDs resolve to official assets; generated matrices removed from active adapter.
- Existing website SVG dimensions, animation classes and accessible labels retained.
- Cookie and security shield retain exact Lucide meanings instead of approximate pixel substitutes.
- Footer renderer, Lamed and identity renderers, motion controller, base/layout styles and binary ticker code compare byte-for-byte with backup. See asset-integrity.json.

## Batch 4: real production browser verification — PASS

Tested production output via Vite preview http://127.0.0.1:4173 in actual Chrome.
Desktop: 1440×1000. Mobile: 390×844.

- Pixel search “code”: 3 matching official SVGs. Line source: 1 matching code-xml SVG, fill=none/stroke=currentColor.
- Size control: computed 72 px and 96 px.
- Color: #4776ff yields computed rgb(71, 118, 255).
- Flicker: computed alpha-pixel-flicker, cycle 1800 ms yields 1.8 s.
- Pagination: 36 → 72 of 248. Technology category: 13 assets. Unmatched query: 0 with recovery message. Reset: 36 of 248, default source restored.
- “code” usage links resolve to Homepage page/build locations. Alternate source roles labeled separately.
- Typography: document.fonts.load returned loaded FontFaces for Geist, Geist Mono, Hacker Noon. Public status confirms all loaded. Live text edits update all 3 specimens; 28 px/24 px sizing verified. Computed families match all 3 requested fonts; real Hacker Noon shapes visible in screenshot.
- Mobile Icon Studio width/scrollWidth/viewport = 390/390/390. Credits = 390/390/390. No horizontal overflow on these surfaces.
- Mobile Credits menu: aria-expanded true on open, false on close, official icon rendering intact.
- Public credits render source links, grant terms and modifications. Footer credits occupies the eighth existing grid slot; artwork wrapper remains intact.
- Homepage: 42 inventoried SVG instances; zero custom signal cells. Footer artwork renders in Chrome; data-footer-frames advances after mount (8 → 1364 observed across browser checks).
- Browser error log: no errors recorded in final checks. Footer credits link navigates successfully to the public Credits heading.
- Initial missing Credits CSS import was corrected; missing typography padding caught in mobile review was corrected before final capture.

Screenshots: pixel-desktop.jpg, pixel-mobile.jpg, line-desktop.jpg,
typography-mobile.jpg, credits-desktop.jpg, credits-mobile.jpg,
footer-desktop.jpg, typography-desktop.jpg, line-mobile.jpg.

## Production build — PASS

`npm --prefix site-next run build` runs TypeScript and Vite successfully.
Vite retains a >500 kB chunk warning (Brand Identity includes the existing color
inventory and Three.js is large). No unresolved imports or build failures remain.

Reduced-motion behavior is covered by the CSS override inspection; OS preference
emulation was not available in this browser tool. No claim of exhaustive visual
regression testing across every page or public deployment is made.
