# Particle Morph — Scroll Narrative

An isolated Colophon study mounted between Particle Sphere and Boolean Field. It uses the page's existing Three.js constructors, GSAP, ScrollTrigger, and Lenis. No second renderer loop or smooth-scroll instance is installed globally. Its single WebGL canvas renders on scroll timeline updates, resize, and brief pointer easing; it sleeps offscreen and when settled.

## Build and integration

Run `npm run typecheck` and `npm run build:motion`. The build bundles the TypeScript through `src/motion/preview.ts`, compiles `bridge.js`, and inserts that source-owned React adapter into the legacy prebuilt `index.html`. It adds one child to Colophon, without rewriting the other experiments. The injected block is marked and replaced idempotently. A content hash on the motion bundle URL prevents stale browser caches from leaving the new component empty.

`bridge.js` is deliberately a small adapter to existing compiled constructor names. If the legacy app is rebuilt with different aliases, update that mapping. Build anchors fail loudly if Colophon's insertion point changes.

## Configuration

Set `window.AlphaParticleMorphConfig` before the React app mounts, or pass the same options to `mountParticleMorph` in a source-based host:

```ts
const options = {
  shape: { kind: 'alpha' },
  density: 6000,
  speed: 1,
  colors: ['#ef3b36', '#3157ff', '#ffffff'],
  // videoSrc: '/assets/your-demonstration.mp4',
};
```

Shape sources: `{kind:'alpha'}`, `{kind:'brand'}`, `{kind:'greek'}`, `{kind:'text',text:'BUILD',font:'Arial'}`, `{kind:'svg',src:'/assets/logo.svg'}` (transparent raster images also work), or `{kind:'mesh',geometry:bufferGeometry}`. SVG/image sources must be same-origin or CORS-enabled and have a nonempty alpha silhouette. Mesh sources use surface-area weighted triangle sampling; non-triangular or degenerate meshes are rejected. Sources are centered and normalized to a 4.2-unit extent.

Settings in the study expose shape, density, scroll speed, and colors. Desktop defaults to 6,000 particles; compact layouts use 60%. DPR is capped at 1.5, square points use a custom shader, and morph targets are sampled once, not allocated per frame. The default source is an extruded geometric A, not a sphere. The solutions target samples the exact Identity-section logo vector with an even-odd heart cutout and all five crown circles. Eighty percent of particles fill the mass; twenty percent reinforce both outer and inner contours. Shallow depth and a near-front-on resolution preserve the negative space.

The scene uses three persistent, equal-length position buffers, `latinA`, `greekAlpha`, and `alphaLogo`: A → Greek lowercase α → Alpha Identity emblem, followed by the existing final depth-field/video reveal. U+03B1 is sampled from an italic mathematical serif face, not a Latin a. The first morph occupies scroll progress 0.12–0.34; α holds through 0.46, and the second morph occupies 0.46–0.70. Smoothstep interpolation works in both directions. Particle IDs are buffer indices; there are no target swaps, crossfaded point objects, or regeneration while scrolling. The camera stays clear of the glyphs during these morphs, then resumes the final fly-through. The same scrubbed GSAP timeline drives perspective camera distance and HTML text. Nothing is spawned on scroll, so upward scrolling uses the identical particle correspondence. Replay scrolls back through the existing Lenis instance.

Reduced motion removes the long sticky narrative, presents all five HTML chapters in normal flow, and renders a static source. No demonstration movie exists in the project: the last chapter is an explicitly labeled preview placeholder. Supplying `videoSrc` replaces it with a native, controls-enabled, plays-inline video. Playback is never forced and pauses when the user scrolls away.

## Reference limits

GiveAHand.ai was inspected live in forward/reverse scroll. Verified motifs include a sampled hand silhouette, red/blue/white square points in depth, a film introduction, and large serif text transitions. This study uses Alpha's A, sans-serif HTML copy, a brand-emblem solution phase, its own timing, and a labeled video placeholder. It is an interpretation, not visual parity.


## Warp and CTA finale

The original five-chapter timeline remains at local time 0–1, including the logo departure and video reveal. It now extends to 1.9: the video holds and fades, the same particle object resolves into a preallocated 420-unit-deep field, and the camera translates along negative Z. A smooth integrated velocity curve accelerates, brakes, and cruises. Points recycle only after crossing the near plane, with near/far opacity fades; there are no radial screen-space explosions, trails, or tunnel rotation. Perspective sizing makes near points larger than distant points.

The two HTML CTAs reveal during braking. From timeline time 1.70–1.90, the right CTA's fill uses `scaleX` from 0 to 1; a separately clipped dark label tracks the fill edge over the white label. All layers ignore pointer events, preserving the whole anchor hit area. Upward scrolling reverses the timeline and fill. Desktop groups are side by side; phone groups stack. Reduced motion shows both CTAs in normal flow with the right button fully filled.

At the finale, a slow camera drift continues while the reader pauses. Rendering is capped at 30fps for that reading phase and stops offscreen or under reduced motion. All particle attributes remain fixed during scrolling, and the renderer, geometry, and square sprite shader are reused. `warp.ts` contains only the velocity integral; the field is created once by the existing sampler.
