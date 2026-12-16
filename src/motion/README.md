# Alpha Digital motion

The live homepage loads `assets/motion/alpha-motion.js`. Its React app mounts the same `createMotionSystem` exported here, passing the **existing** GSAP (`rt`), ScrollTrigger (`Bt`) and Lenis (`ij()`) instances. No second React root, smooth-scroll instance, or permanent particle RAF is added. The original site remains in `index.html`.

## React / TypeScript

```tsx
import { useMemo } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AlphaMotion, alphaMotionConfig } from './motion';
import type Lenis from 'lenis';

export function MotionLayer({ lenis }: { lenis: Lenis | null }) {
  const dependencies = useMemo(() => ({ gsap, ScrollTrigger, lenis }), [lenis]);
  return <AlphaMotion dependencies={dependencies} config={alphaMotionConfig} />;
}
```

For a new app that does not already have scrolling, `createMotionDependencies()` creates a Lenis instance driven by GSAP's ticker. Call its `destroy()` on unmount. Do not use this helper in the existing Alpha Digital preview: the preview already owns Lenis. Include `lenis/dist/lenis.css` when using the helper in another app.

## Replace assets and tune motion

```ts
import { alphaMotionConfig, presets } from './motion';
import type { MotionConfig } from './motion';

export const config: MotionConfig = {
  ...alphaMotionConfig,
  packs: {
    brand: {
      sprites: [
        { id: 'heart', src: '/illustrations/heart.svg' },
        { id: 'orb', src: '/illustrations/orb.webp' },
        { id: 'badge', src: '/illustrations/badge.png' },
      ],
      colors: ['#4776ff', '#f24646'],
    },
  },
  clickPack: 'brand',
  click: { ...presets.bloom, quantity: 18, force: 210, gravity: 320, duration: 1.3 },
  sections: { '#design': 'identity', '#software': 'engineering' },
  decorations: [
    { selector: '#design', pack: 'identity', x: .94, y: .06, size: 60, travel: 95, rotation: 45 },
  ],
};
```

Use `svg: '<svg ... fill="{color}">...</svg>'` for inline SVGs that should be tinted by the palette. External assets keep their authored colors and transparency. An optional `frame: {x, y, width, height}` crops atlas sprites for **canvas bursts**. The supplied library consists of original vector hearts, arrows, stars, orbits, cubes, brackets and pixel grids; no reference assets were copied.

`useAlphaMotion(dependencies, config)` returns a ref to the controller for programmatic `burst(clientX, clientY, pack, preset)`. `data-motion-pack="identity"` selects a collection on any element/section. `data-motion-ignore` excludes a subtree. Header controls, forms, text fields and editable content are excluded automatically. Links retain their native behavior; no events are canceled.

Preset units: force in CSS px/second, gravity in px/second², duration in seconds, size in CSS px, spread/direction in radians, rotation in radians/second. `trails` is capped at three. Defaults: 14 particles, 190 force, 340 gravity, 1.15 seconds. Touch is limited to 12 particles; dragging more than 9px cancels the burst. A hold increases launch force by up to 50%.

## Lifecycle and performance

- Fixed transparent canvas, pointer-events disabled, DPR capped at 2.
- 144 reusable particle records by default; hard maximum 512.
- Analytical trajectories, exponential drag, gravity, per-particle spin/lifetime, eased scale and late fade.
- Two faint previous-position stamps provide trails without leaving dirty pixels.
- Assets loaded once outside the draw loop; drawing does not change React state.
- RAF stops when the pool is empty. Hidden tabs clear bursts; reduced-motion preference disables bursts and decorations, including changes made while the page is open.
- DOM decorations use scoped GSAP contexts, transform/opacity only, clipped absolute layers. Route replacement rebuilds and disposes section timelines. Destroy removes listeners, observers, canvas and timelines; it never kills the host's other animations.
- Seeded section selection varies symbol, rotation, travel, and reveal progression while staying reproducible. Marks stay in outer gutters at low opacity.

## Reference inspection (2026-11-15)

Inspected `https://craft.wild.as/` live, including a blank-area click and scrolling into the origin/shift sections; read its delivered inline scripts and canvas/SVG elements.

The current reference uses procedural Canvas 2D, **not illustrated sprite-sheet explosions**: `hero-kv` is a DPR-scaled pixel heat field. Pointer-down charges a wave, pointer-up releases it, quick taps are gentle and longer holds stronger. `heartBoom` emits 16 independent damped sparks; heart and arrow stamps are generated from cells. Section position and cursor zones change the field's behavior. DOM content reveals use IntersectionObserver/CSS transitions; smiley faces and floating hearts use SVG/DOM. The inspected page did not load GSAP or Lenis. Its behavior may differ from earlier versions.

This implementation adapts the quick response, radial release, pixel motifs, controlled decay and section-specific symbols into the requested reusable sprite architecture. It uses Alpha Digital's existing GSAP/Lenis integration and brand palette rather than copying the reference's yellow/green field or page-shake effects.

## Build and checks

```sh
npm install
npm run typecheck
npm test
npm run build:motion
python3 -m http.server 8000 --bind 127.0.0.1
```

Rebuild after changing TypeScript. The generated local bundle and source map are checked-in deliverables, so the existing static homepage works without a build server. Engine tests cover precise origins, independent velocities, bounded pooling, complete expiry, gravity/drag, and invalid input.


## V2: Quiet Signal + contextual cursor

The original particle pool, click presets, scroll timelines and single overlay remain in use. `cursor.ts` adds easing and a 200–400 ms opacity crossfade; `field.ts` supplies a sparse bounded cell pool. Both share the controller's RAF. Input is stored without React state. Section changes are resolved from the DOM on native/Lenis scrolling even when the pointer is stationary.

Default cursor sections: capabilities → cube, software → orbit, growth → arrow, process → seven flowing squares, design → pixel heart. Hero, contact and footer disable the new signal to preserve the globe, form and existing footer. Links/buttons/inputs and text selection suppress the follower; typography rectangles are erased from the contextual layer before the original bursts draw. The native cursor is never hidden.

```ts
const cursorConfig = {
  cursor: {
    cellSize: 8,
    maxCells: 150,
    radius: 48,
    idleDelay: 0.65,
    smoothing: 13,
    sections: {
      '#software': { mode: 'shape', pack: 'engineering', sprite: 'orbit', size: 34 },
      '#design': { mode: 'shape', pack: 'identity', sprite: 'heart', size: 30 },
      '#process': { mode: 'flow', radius: 42 },
      '#contact': { mode: 'off' },
    },
  },
};
```

`sections` under `cursor` replaces the default cursor mapping when supplied; the original top-level `sections` remains the click-pack mapping. Any sprite ID in a custom SVG/PNG/WebP pack can be used by a shape profile. External images keep their authored colors. Defaults resolve `--color-blue`, `--color-violet`, `--color-signal` and text/surface contrast from the active section. Changes to theme classes, `data-theme`, or inline CSS tokens refresh the palette and crossfade the tinted SVG asset. Reduced motion is watched live; touch/coarse pointers do not get a sticky cursor follower, while the original bounded click burst remains available.

The field is transparent when dormant: no grid lines or opaque backing are ever painted. Stable spatial sparsity and independent low-frequency opacity gates give cells controlled variation. Proximity and pointer speed determine energy, which decays exponentially. The same RAF stops after the follower/cells/bursts expire. Only active cell records are iterated. DPR is capped at two.

`controller.stats()` and the overlay's `data-motion-stats` expose bounded timing samples, active cells/particles, selected identity, crossfade layers and idle state. The DOM snapshot updates at most four times per second while active and once at sleep. CPU draw timings include controller context/mask work; they exclude GPU compositing and do not measure the site's separate WebGL systems. Frame intervals describe this active signal RAF, not a guaranteed site-wide frame rate.

### Real-browser verification

Open `/motion-verification.html` on the local server. This development-only page uses real Canvas, GSAP and Lenis, checks nontransparent pixels, crossfades, token changes, stationary-pointer scrolling, reduced-motion changes, idle frame counts, layout positions and remount cleanup. Its pointer paths and media preference are controlled/emulated; the Canvas and timelines are not mocked. Run at desktop/tablet/mobile viewport sizes. A renderer recording and PNG frame can be downloaded, along with the JSON report. The recording composites the actual transparent overlay onto a labeled review background; it is not a screen recording of the production page.

The production site never loads the verification bundle. Build both local bundles with `npm run build:motion`; no additional packages were introduced for V2.
