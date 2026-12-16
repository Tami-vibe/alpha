# Compact animated Icon Studio

Verified in real Chrome against production preview, November 17, 2026.

- PASS: All 48 project replacement roles have fixed-cell motion. Archived originals remain static references.
- PASS: All 248 pixel gallery assets have animation cells; zero SVG parser errors.
- PASS: All 34 Lucide gallery assets and 48 Lucide comparison roles have sequential native-stroke pulses.
- PASS: 193 existing displayed route/component usage records retained, now including relative source-file paths. Original manifest unchanged.
- PASS: 1920 px viewport shows 5 cards per row; 1360 px shows 4; 390 px shows 1.
- PASS: Mobile grid width/scrollWidth = 350/350, no overflow.
- PASS: Still disables the animation; setting Cycle to 1800 ms produces computed 1.8 s.
- PASS: Search, source switching and Reset preserve the compact layout.
- PASS: Off-screen cards pause motion (230 of 248 gallery cards paused in the full-gallery audit).
- PASS: Final browser error log empty. TypeScript + Vite production build succeeds.

Files: src/icons/signal-motion.ts, geometry.ts, library.ts, comparisons.ts,
studio.css, motion.css. Pixel paths follow direction, contour, radial or reading
order by semantic icon name. Original 1.7-unit Alpha cells retain their gutters;
Lucide line geometry is retained. These additional motion rules apply to the
studio; the four existing live capability signals keep their shared logic.

Build retains the existing large-chunk warning.
