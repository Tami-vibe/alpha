# Footer artwork — PASS for tested Company page

Actual cause: CONFIRMED. The full-page screenshot captures an offscreen canvas before its lazy renderer mounts. User-visible defect: NO on the tested normal-scroll path. No production fix warranted.

## Source lifecycle
- src/shared/footer.ts:13–22 observes the actual footer canvas with a default-root IntersectionObserver (no preload margin). Only intersection triggers the dynamic import at line 16. Observer then disconnects; mount is protected by active/revision state. pagehide disposes, pageshow remounts.
- src/effects/footer-wordmark.ts:31 onward owns Canvas 2D rendering. A second IntersectionObserver gates frame scheduling; document.hidden also suspends work. ResizeObserver and fonts.ready wake/rebuild rendering. Buffer dimensions are assigned from the CSS canvas box. Default rendering runs approximately 24fps; reduced motion paints a fixed-time frame and does not continuously reschedule. The pending marker clears and data-footer-frames increments only after drawing.
- No GSAP/ScrollTrigger controls the footer artwork. The dependency is real viewport intersection, followed by dynamic module loading, Canvas 2D context acquisition and requestAnimationFrame.

## Browser proof
Chrome, Company route, normal motion; native viewport 1920×936, document visible.

| State | scrollY | Canvas top | Buffer | Pending | Frames |
|---|---:|---:|---|---|---:|
| Fresh top | 0 | 3061.766 | 300×150 default | yes | absent |
| Scroll 1 | 936 | 2125.766 | 300×150 | yes | absent |
| Scroll 2 | 1872 | 1189.766 | 300×150 | yes | absent |
| Scroll 3 | 2808 | 253.766 | 1920×449 | no | 7 |
| Visible later | 2808 | 253.766 | 1920×449 | no | 277 |
| 400ms later | 2808 | 253.766 | 1920×449 | no | 288 |

CSS box 1920×449.266; display:block, visibility:visible, opacity:1. Wordmark and field visually confirmed. Captured error/warning logs: none. Browser reduced-motion emulation from the prior batch was removed through DevTools “Don’t emulate CSS prefers-reduced-motion”; matchMedia reduce=false confirmed. Viewport override reset; DevTools closed. No OS motion setting changed.

## Evidence and changes
- company-before-full.jpg: genuine fresh offscreen capture (pending canvas).
- company-after-viewport.jpg and company-after-full.jpg: visible, painted footer.
- before-after.jpg: matching footer regions extracted from those captures.
- evidence.json: before/steps/after/frame progression and console diagnostics.
- REPORT.md: this checkpoint.

Production files changed: NONE. Prior tests were not rerun. Lazy loading remains enabled.

## Remaining work
The footer screenshot blocker is resolved for the requested one-page reproduction. Future screenshot QA must actually scroll the canvas into view, wait a bounded interval for data-footer-frames>0, then capture. Offscreen full-page screenshots alone do not certify lazy artwork. This batch does not certify every route, device, experimental animation, or detailed whole-site visual quality; those remain separate batches.
