# Official icon sources

The experimental generated pixel matrices have been replaced with official SVG assets.
`geometry.ts` is now a compatibility adapter, not a geometry generator.

- Pixel: `@hackernoon/pixel-icon-library` 1.1.0, 248 regular SVG assets.
- Line: `lucide-static` 1.74.0, 34 standard semantic choices used by this site.
- `official-catalog.json` records upstream file paths, SHA-256 checksums, categories,
  original SVG geometry, and matching inventory IDs.
- `official-runtime.json` maps the 48 stable website IDs to official geometry.
- Cookie and security shield use Lucide because the chosen HackerNoon regular
  source has no exact equivalents. No approximate custom geometry is generated.

The existing manifest retains page/route/component usage records. The studio
separates actual placements from alternate-source equivalents. Artwork and
procedural renderers remain under their original owners.

Studio controls only affect previews: source, category, search, size, color,
whole-SVG flicker, lift on hover/focus, duration, and reset. Pixel sizes use
24 px increments. Reduced-motion CSS disables preview animations and transforms.
There is no third-party asset-pack download feature.

## Alpha pixel redraws and cell styles

Roles whose downsampled HackerNoon geometry no longer read as their meaning
(megaphone, envelope, lock, briefcase, bar chart, close, interface layout,
brand mark, design pencil) and several uneven Alpha symbols are hand-drawn on
the 11×11 Alpha lattice. `semantic-definitions.json` holds each matrix and its
visual definition; `official-runtime.json` holds the matching `alpha-*` markup.
Menu bars, the application grid and square brackets keep HackerNoon geometry.

`withSignalMotion` draws the same cells as squares (site default), small dots,
or terminal symbols (`#` or `01`). The studio's “Pixel style” control previews
them. Every style stays black and white with the single red outline accent.
Pre-redraw copy: `../artifacts/backups/icons-before-redraw-20261117/`.

## Attribution and licenses

HackerNoon icon images: CC BY 4.0, as specified in upstream README; package-level
MIT metadata applies to other repository files, not the icon image grant.
Lucide: ISC with MIT notices for Feather-derived icons.
Public credits: `/credits/`, linked in every standard footer's existing grid.
Full source records and license terms: `vendor/licenses/`.

Font inspection and originals: `vendor/hackernoon-font/`.
Hacker Noon 2.0 is a CSS alias `Hacker Noon`, locally converted from the official
TTF to WOFF2 without glyph edits. The source grants “Free for all” and the supplied
files declare fsType=0. No standardized font license is claimed.

## Verification and preservation

Source backup: `../artifacts/backups/site-next-before-hackernoon-20261117.tar.gz`
(relative to site-next). Original shared font assets remain outside this directory.
Verification record and real Chrome screenshots: `qa/hackernoon/`.
Production build: `npm run build` from `site-next`.

## Alpha comparison view

The studio opens with the 48 existing Alpha icon roles, showing an archived
original beside its official replacement and a plain-language meaning.
`comparisons.ts` uses the existing catalog and manifest. Snapshot provenance:
`archive/README.md`. The full asset gallery remains the secondary studio view.
Verification: `qa/icon-comparisons/VERIFICATION.md`.
