# Single-insight globe update

The current story supersedes the previous globe-v2 four-card layout and its 28-second acceptance expectations.

Changed only cinematic-globe.ts, hero-data-labels.ts and homepage style.css.

Each six-second beat focuses its existing regional hub for 2.2 seconds, highlights the hub at 1.8 seconds, activates its single route at 2.3 seconds, reveals the matching card at 3.2 seconds, and hides it at 5.7 seconds. The 2.5-second insight window ends before the next region begins. Other routes and inactive cards are hidden. Grid remains understated; scanning band remains removed.

Four beats: US consumer spending, Europe/global luxury context, Asia/Chinese luxury context, US Gen Z travel. Existing statistics and sources retained. Asian routes are illustrative regional context, not claims that the existing Singapore hub is a Chinese city or measured consumer activity. Only the US PCE card receives a US regional leader.

Browser checks passed in Chrome at 1440×900 and 390×844. Sampled every 100ms over a complete loop using Playwright's controlled browser clock: never more than one visible or accessible card; all regions followed rotating → hub → route → insight; correct card order; zero horizontal overflow and zero browser runtime errors. Reduced motion showed exactly one static insight. Captured and visually inspected the region-specific screenshots in this directory; numeric observations are in results.json. A final CSS adjustment reserves two title lines so the card slot does not jump when region names wrap.

The two modified TypeScript effect modules pass their isolated TypeScript check. Whole-site typecheck is blocked by an unrelated missing Chart symbol in src/pages/pulse/index.ts:97. Whole-site Vite build is blocked by an unrelated malformed selector around line 39 of the Pulse stylesheet. Pulse files were not modified by this task.
