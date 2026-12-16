# Cinematic globe V2 engineering report

Implemented and verified on November 18, 2026. Preview: http://localhost:5173/.

## Source changes

- `src/effects/cinematic-globe.ts`: geographic grid, deterministic narrative, rotation focus API, interaction priority, reduced motion and lifecycle.
- `src/effects/hero-data-labels.ts`: subscribe cards to globe state; stable layout, published-context caption, pause control and projected Canvas leader. Removed independent timers and inaccessible, focusable hidden cards.
- `src/pages/home/style.css`: scene emphasis and responsive card placement; removed independent card breathing/pulse animations. Existing card fonts, padding, desktop dimensions, source text and values retained.
- `src/pages/home/index.ts`: pass the callable globe controller to cards and dispose the hero during Vite hot replacement as well as pagehide.
- `vite.config.ts`: allow the existing parent workspace assets in development. Both original Geist fonts previously returned errors and now load successfully.

No dependencies added. Canvas 2D retained. Hub coordinates, all 18 geographic paths, land dataset, original entrance module, header, typography tokens, and Colophon sphere source retained. Build regenerated `dist/`. QA artifacts and the reusable browser runner are in this directory.

## Geographic grid

Twelve meridians at 30° intervals and eleven parallels at 15° intervals, sampled every 2°. Immutable points use the same `unit()` and `project()` functions, yaw, axial tilt, CSS-pixel radius and DPR transform as the land. Drawn before land/routes/hubs with a 0.65px stroke and at most 0.08 blue alpha. Depth-based smooth fading removes rear segments and prevents a hard horizon cutoff; a circular clip prevents spill beyond the sphere.

Browser instrumentation inverse-projected 1,515 drawn grid segments: zero grid-coordinate mismatches and zero endpoints outside the sphere. Front/back regional anchor depths measured +0.946 and −0.462. Focus placed New York at x=300 on a 600px canvas; latitude keeps its correct height under the fixed axial tilt. A 179° to −179° focus took the short turn.

## Story and interaction

One requestAnimationFrame clock advances visible, uninterrupted story time:

| Scene | Duration | Choreography/context |
| --- | --- | --- |
| Global consumers | 6.5s | Progressive blue consumer markers; US PCE and Gen Z travel context |
| Global businesses | 7s | Red businesses; selected existing paths; transfer and arrival response; luxury/business context |
| Infrastructure & data | 7s | Existing Asia-region routes; outward and return pulses; contextual card after transfer |
| Connected global economy | 7.5s | Several existing routes together, gentle rotation, all four cards and both worldwide statistics |

The loop is 28 seconds. These are illustrative relationships, with published figures, not live activity or infrastructure claims. Global and Chinese figures have no fabricated geographic anchor. Only the US figure may receive a regional leader using the existing New York projection. Leaders use cached layout and Canvas commands on the shared clock, with depth fading and no frame-by-frame DOM geometry writes.

The callable disposer also exposes `pause()`, `resume()`, `focusOn()`, `getState()`, `onSceneChange()` and `onFrame()`. Focus uses the shortest yaw difference and a smooth quintic transition. Pointer down cancels focus immediately; dragging preserves the original angular sensitivity, capture and inertia. Story time freezes during interaction and resumes after four idle seconds. A keyboard-accessible pause button controls the same clock. Offscreen and hidden documents stop the loop without a time jump. Reduced motion shows a static connected economy with all statistics readable; live switching back to normal motion resumes successfully.

## Acceptance evidence

| Acceptance | Result | Actual evidence |
| --- | --- | --- |
| Grid aligned with rotating land | PASS | Shared geometry; inverse projection checks; inspected Atlantic, Europe/Africa, Asia and Pacific views |
| Front/back occlusion | PASS | Depth and clipping assertions, inspected horizon fades; negative-depth US leader hidden |
| Scene order and smooth loop | PASS | Deterministic clock and real browser loop: consumers → businesses → data → economy → consumers |
| Marker/route/card synchronization | PASS | Shared scene time; cards delay until connection/transfer stages; real scene/card snapshots saved |
| Drag priority and inertia | PASS | 90px drag on 600px canvas produced exactly 0.471239 radians; no scripted drift while held; inertia and four-second resume verified |
| Pause/resume and offscreen | PASS | API and button tests; offscreen intersection cancels RAF; visibility event handler tested with simulated document-hidden state |
| Mount/unmount cleanup | PASS | Four mount/dispose cycles: 0 remaining RAFs, 0 globe listeners, 0 observers; repeated pagehide/pageshow events leave one card layer and one leader layer |
| Desktop/tablet/mobile | PASS | Captured and inspected 1440×900, 768×1024, 390×844; zero horizontal overflow, overlapping cards, card text overflow or center coverage |
| Header collisions/clipping | PASS | DOM bounds and screenshots; desktop caption begins at y=85.2 below the 72px header |
| Understated grid | PASS | Max measured alpha 0.08, smooth horizon fade, screenshots inspected |
| Original hero comparison | PASS / NOT TESTED | Compared captured local before state and unchanged source typography/framing. No separate original screenshot was attached, so comparison to that missing reference is NOT TESTED. Before capture documents the pre-existing font-loading failure. |
| Reduced motion | PASS | Native browser media emulation at all three widths; unchanged canvas pixels over 400ms; all four cards active; preference toggle after repeated restores also verified |
| Measured timing/stutter | PASS in emulation | See table below; no sustained stutter in measured samples |
| Layout work | PASS | 0 globe layout reads during each eight-second sample; 3–4 whole-page layouts rather than continuous layout. Existing whole-page CSS/GSAP motion still recalculates styles. |
| Typecheck/build/tests | PASS | Site typecheck and production build; root typecheck; all 13 existing tests passed |
| Existing design/motion scope | PASS | Entrance source, header, type tokens, all statistics, land and Colophon sphere unchanged; original Geist fonts verified loaded |
| Physical devices / other engines | NOT TESTED | Chrome desktop and viewport/DPR emulation only; no physical phone/tablet, Safari or Firefox measurement |

## Observed performance

Eight seconds per viewport in local headless Chrome, one page at a time; mobile uses DPR 2 with desktop CPU and no CPU throttling. Values are observed, not a device guarantee. Draw timing is measured from the globe's clearRect through its synchronous RAF work.

| Width | Frames | Observed FPS | Mean interval | p95 interval | Mean globe work | p95 globe work | Layout reads | Whole-page layouts |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1440 | 480 | 60.00 | 16.67ms | 17.00ms | 1.07ms | 1.20ms | 0 | 3 |
| 768 | 481 | 60.00 | 16.67ms | 16.90ms | 1.03ms | 1.20ms | 0 | 4 |
| 390 | 481 | 60.02 | 16.66ms | 18.20ms | 1.15ms | 1.40ms | 0 | 4 |

No browser runtime errors. The production build retains its existing warning about large unrelated brand/Three.js chunks. No remaining implementation failures observed within the tested scope.

## Evidence and reproduction

- `results.json`: assertions, measured bounds, scene states, performance and regression results.
- `verify.mjs`: controlled-clock functional checks plus real-time browser captures and performance probes. Use an existing Playwright installation via `PLAYWRIGHT_MODULE`; no app dependency required.
- `before-desktop.png`: captured original local hero.
- `desktop-consumers.png`, `desktop-businesses-1440.png`, `desktop-data.png`, `desktop-economy.png`: four orientations/scenes.
- `desktop-businesses-768.png`, `desktop-businesses-390.png`: tablet/mobile hero captures (filenames retain the runner's shared prefix).
- `reduced-1440.png`, `reduced-768.png`, `reduced-390.png`: static accessible versions.
