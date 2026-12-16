# Global UI contract and verification

Browser: Chrome, local Vite :5173. Measurements are DOM rectangles, fonts loaded; screenshots captured after 600ms for static introductions and 2500ms for animated exceptions. Before values come from the preceding read-only audit.

## Header-bottom to eyebrow-top (pixels)

| Route | 1440 before → after | 768 before → after | 390 before → after |
|---|---:|---:|---:|
| /capabilities/ | 144 → 80 | 92.156 → 80 | 80 → 80 |
| /technology/ | 158.398 → 80 | 84.477 → 80 | 80 → 80 |
| /approach/ | 80 → 80 | 80 → 80 | 80 → 80 |
| /company/ | 80 → 80 | 80 → 80 | 80 → 80 |
| /products/ | 158.398 → 80 | 84.477 → 80 | 80 → 80 |
| /institutions/ | 80 → 80 | 80 → 80 | 80 → 80 |
| /data-security/ | 80 → 80 | 80 → 80 | 80 → 80 |
| /accessibility/ | 80 → 80 | 80 → 80 | 80 → 80 |
| /investors/ | 80 → 80 | 80 → 80 | 80 → 80 |
| /contact/ | 172.797 → 80 | 92.156 → 80 | 80 → 80 |
| /privacy/ | 128 → 80 | 76.797 → 80 | 64 → 80 |
| /cookies/ | 128 → 80 | 76.797 → 80 | 64 → 80 |
| /colophon/ | 80 → 80 | 80 → 80 | 80 → 80 |
| /brand-identity/ | 154.805 → 80 | 259.266 → 80 | 48 → 80 |

42/42 standard/editorial alignment cases PASS. Standard eyebrow→H1 =20px; actual H1 box→description =24px in all applicable cases. Editorial variant retains 48px eyebrow→H1 and its original title/signature treatment. Header remains fixed 72px. Horizontal overflow =0 in all 48 route/viewport cases including exceptions.

## Contract ownership

`src/styles/layout.css`: --header-height, --hero-top, --hero-heading-gap, --hero-description-gap, --hero-description-width, --section-space. Existing container/gutter/font/color tokens retained. Standard titles use existing --text-title, 600, 1.02, -.04em. Descriptions use --text-lede and --leading-relaxed. `.hero-title` establishes flow-root to contain reveal-line negative margins without changing animation clipping. Bottom-spacing variants preserve each existing bottom measure.

Breakpoints remain 640/768/1024px for utilities, 480/768/1024px for identity grids, and 767px editorial mobile rule. No new breakpoint added. The section-space token documents existing 80px rhythm; unrelated section compositions were preserved rather than globally reset.

## Intentional exceptions

Homepage and standalone cinematic hero keep original typography/composition/motion. Brand Identity aligns its introduction at 80px but keeps large editorial type, art, signature, 48px heading gap and minimum height. Contact retains dark backdrop. Colophon retains all interactive studies. No GSAP, shader, renderer or particle source changed.

## Functional icon inventory and ownership

| Icon | Source | Geometry / behavior |
|---|---|---|
| menu | duplicated route headers | 18px, 24-unit SVG, currentColor, stroke 2; shared navigation swaps state |
| close | src/shared/secondary-navigation.ts | 18px, 24-unit SVG, stroke 2; Escape closes and restores focus |
| arrow-right | Home, Capabilities, Technology, Company, Approach HTML | 24-unit SVG, stroke 2; inline context sizing retained; existing hover translation |
| arrow-down | Home HTML | 16px, stroke 2; existing hover translation |
| arrow-up-right | Contact HTML | 18px, stroke 2; existing diagonal hover translation |

Pixel symbols, crown/heart identity artwork, canvas sprite packs and experimental diagrams are artistic families, not functional UI icons. Motion sprites: heart, arrow, star, orbit, cube, bracket, grid in src/motion/sprites.ts; animation owned by controller/home. Home capability line drawing and pixel reveals owned by src/motion/home.ts. Brand Identity artwork owned by src/pages/colophon/identity.ts and lamed.ts, mounted by src/pages/brand-identity/index.ts. Geometry and animation sources preserved. No new icons added.

## Validation limits

Production build PASS (existing Three.js chunk warning). Saved geometry assertions passed against real measurements; assertion smoke check also rejects deliberate 10px drift. Mobile menu click/Escape PASS. Browser reduced-motion emulation unavailable: NOT VERIFIED. Root motion tests exercise reduced-motion behavior, but are not a substitute for browser emulation. Screenshots cover viewport introductions; no complete scrolled-section/motion-interaction certification or historical before screenshots. Full premium visual certification therefore remains incomplete. No backend contact service exists; existing notice retained. Color palette unchanged; comprehensive contrast audit and renderer-palette deduplication deferred to avoid unverified changes.

## Exact source files modified

- `site-next/accessibility/index.html`
- `site-next/approach/index.html`
- `site-next/brand-identity/index.html`
- `site-next/brand-identity/style.css`
- `site-next/capabilities/index.html`
- `site-next/colophon/index.html`
- `site-next/company/index.html`
- `site-next/contact/index.html`
- `site-next/cookies/index.html`
- `site-next/data-security/index.html`
- `site-next/engineering/index.html`
- `site-next/index.html`
- `site-next/institutions/index.html`
- `site-next/investors/index.html`
- `site-next/privacy/index.html`
- `site-next/products/index.html`
- `site-next/src/styles/layout.css`
- `site-next/technology/index.html`
- `site-next/qa/hero-contract.mjs` (new reusable browser adapter checks)
- `site-next/qa/measurements.json`, `functional.json`, `UI-SYSTEM.md` and screenshots (new QA artifacts)

Vite regenerated dist/ output. Regression runner: import runHeroContract from qa/hero-contract.mjs and supply an existing Playwright-compatible page. No package installed.
