# Alpha icon comparison view

Verified November 17, 2026, against the production Vite preview at
http://127.0.0.1:4173/brand-identity/#icon-library in real Chrome.

## Reused sources

- src/icons/library.ts and studio.css: existing source, search, size, color,
  motion, reset and gallery controls.
- src/icons/manifest.json: 48 stable roles and existing page/component links.
- src/icons/official-catalog.json and official-runtime.json: actual official
  replacement assets and current website mappings.
- Pre-HackerNoon backup geometry: 48 exact original Alpha specimens, frozen
  in archive/alpha-before-hackernoon.json. See archive/README.md for provenance.

## PASS evidence

- Default view is Alpha → Replacement. Every row contains original, replacement,
  meaning, category, asset name/source and expandable website locations.
- Load more yields 48 of 48 roles. DOM audit: 48 original SVGs, 48 replacement
  SVGs, zero missing descriptions.
- Search by meaning “Software engineering” yields 1 matching role.
- Source switch changes Software from HackerNoon/code to Lucide/code-xml.
- Pixel source retains Lucide/shield-check for Data & Security and explicitly
  labels the fallback. No replacement icon geometry was invented.
- Motion assets category yields all 7 sprite roles.
- Secondary Browse asset gallery view retains 248 HackerNoon assets; searching
  code yields the existing 3 assets. Returning to comparison view works.
- Size 96 produces computed 96 px for both specimens; #4776ff produces
  rgb(71, 118, 255). Flicker applies to replacement only; original animation=none.
- Reset restores the default pixel source, 72 px size, still motion and search.
- Mobile 390×844: studio width/scrollWidth/viewport = 390/390/390. Original and
  replacement stay side by side beneath meaning and website links.
- Desktop 1440×1000: meaning/location column and aligned comparison specimens
  render correctly. Screenshots: desktop.jpg and mobile.jpg.
- Final browser error logs: empty.
- Production build: TypeScript and Vite PASS. Existing large-chunk warning
  remains; no build errors.

Scope: presentation and comparison metadata only. Existing website replacement
mappings, typography, motion renderers, other sections and footer remain intact.
