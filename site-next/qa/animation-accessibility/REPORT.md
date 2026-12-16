# Animation accessibility — PARTIAL, NOT CERTIFIED

Normal/reduced paired captures are in this directory. Sample media-query values are recorded in samples.json. Each pair was separated by a 450ms bounded wait; screenshot/remote overhead means this is not an exact FPS benchmark. Reduced samples used attached Chrome DevTools; closing DevTools removes emulation. Normal motion restored and verified false before final checks.

## Inventory
| Source under site-next/src | Owner | Reduced handling | Browser status |
|---|---|---|---|
| effects/capability-canvases.ts | Home capability cards | Explicit media query | NOT VERIFIED |
| effects/hero-particles.ts | Home hero | Explicit media query | NOT VERIFIED |
| effects/footer-wordmark.ts | All main-site footers | Explicit media query | NOT VERIFIED |
| effects/scattered-attention.ts | Home attention strip | Explicit media query | NOT VERIFIED |
| effects/globe/entrance.ts | Home hero GSAP | Explicit media query | NOT VERIFIED |
| effects/globe/renderer.ts | Home Three.js globe | Explicit media query | NOT VERIFIED |
| pages/capabilities/backdrop.ts | Capabilities | Explicit media query | PASS counter suppression; 80→144 normal, 1→1 reduced |
| pages/technology/torus.ts | Technology; engineering alias | Explicit media query | PASS static reduced / active normal after sizing fix |
| motion/home.ts | Home scroll reveals, pixel and path drawing | Explicit media query | NOT VERIFIED |
| motion/controller.ts | Home cursor, click particles, signal field, decorations | Explicit media query | NOT VERIFIED |
| motion/ColophonSignal.ts | Colophon signal | Explicit media query | NOT VERIFIED |
| motion/secondary.ts | Technology diagrams; Approach progress, diagrams and background transitions | Explicit media query | NOT VERIFIED |
| pages/colophon/identity.ts | Colophon and Brand Identity SVG variants | Explicit media query | NOT VERIFIED |
| pages/colophon/lamed.ts | Colophon and Brand Identity morph controls | Explicit media query | NOT VERIFIED |
| pages/colophon/boolean-field.ts | Colophon Boolean canvas | Explicit media query | NOT VERIFIED |
| pages/colophon/boolean-text.ts | Colophon Boolean text | Explicit media query | NOT VERIFIED |
| pages/colophon/particle-sphere.ts | Colophon sphere (sphere-original.ts low-level implementation) | Explicit media query | NOT VERIFIED |
| pages/colophon/math-lab.ts | Colophon harmonograph + phyllotaxis, attractor, flow, pixels, harmonograph, superformula, chladni; shared mathematical heroes | Explicit media query | PASS sampled harmonograph: 21→35 normal, 1→1 reduced; other formulas NOT VERIFIED |
| pages/investors/index.ts | Investors attractor | Explicit media query | NOT VERIFIED |
| experiments/particle-morph/index.ts | Colophon particle narrative/warp | Explicit media query | NOT VERIFIED |
| ../experiments/cinematic-hero/index.html | Standalone cinematic Canvas 2D + CSS entrance | Startup media query; static draw | NOT VERIFIED |

Shared math-hero.ts owners: Company phyllotaxis, Institutions chladni, Data Security pixels, Accessibility superformula. Low-level engine/cursor/field/sprites and Boolean/sphere originals inherit owner lifecycle; not independent mounts. CSS hover/transition utilities have no blanket reduced-motion override; assess separately as interaction feedback.

## Measurements and caveats

- Sphere: normal counter 81→140; reduced screenshot pair identical, but no sphere frame counter in reduced still() path. Detailed control/static-content check NOT VERIFIED.
- Boolean: normal 79→138. Reduced anchor landed at footer after reduced-layout changes; Boolean reduced behavior NOT VERIFIED, not falsely passed from the footer counter.
- Home: normal frame pair changed 8.5% of screen pixels; reduced changed 0.27%, which can include entrance/viewport effects. No isolated globe/particle frame counters: NOT VERIFIED. Cursor stats reducedMotion=true, running=false, particles=0; pointer interactions NOT VERIFIED.
- Footer: reduced visible incidental sample footerFrames=1→1; normal visitor rendering previously verified in QA Batch 1. This batch does not certify preference-change and pointer feedback.
- No controls exercised in this batch. Console evidence is saved in console.json; performance profiling not completed.

## Confirmed performance defect and fix

Technology initializeTorus resized its drawing buffer from a canvas with unconstrained CSS intrinsic dimensions. At DPR 2 this fed back into ResizeObserver and buffer size grew from 1228800×614400 to approximately 33554432×33554430. Confirmed independently of motion preference. Minimal local fix: bind canvas CSS width/height to existing host (100%); restore prior style during cleanup. No rotation rates, shaders, hero layout, color or footer loading changed.

Postfix reduced: 541×308, torusFrames 1→1. Postfix normal: 864×299, torusFrames 27→55. Viewport differs because DevTools was attached for emulation. Both buffers stable within pair. Production build PASS (existing chunk warning). Exact production file changed: site-next/src/pages/technology/torus.ts.

## Remaining checkpoint

Continue isolated visible pixel/frame tests for Home renderers, all math formulas, SVG identity, Lamed controls, Boolean reduced anchor, sphere controls, particle morph and signal, footer preference changes, cinematic runtime changes and CSS interactions. Inventory source-level guards are not certification. Full site animation accessibility remains NOT VERIFIED.
