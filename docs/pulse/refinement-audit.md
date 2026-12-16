# Pulse refinement audit, November 19, 2026

Audit completed before edits. Before screenshot: artifacts/pulse-refinement-2026-11-19/before-italy-1440.jpg.

1. `atlas.update()` ranks every place in the selected metric regardless of selected geography. Reproduced Italy selection showing Malawi, Rwanda and other African gasoline observations.
2. Food ledger and sector preview values are rendered once in index.ts and never updated on selection. These violate geographic consistency even when top KPIs change.
3. `entryTouchesIso()` treats any member of `countries` as an individual country observation, including shared aggregates. Require exact single-country scope for national observations.
4. Selected boundary only receives a slightly thicker neutral line. No brand-red fill, contrasting outline or geographic identity header.
5. Map layers are removed and recreated on every update; map click fits twice. This makes animation fragile and can lose focus. Reuse Leaflet layers, style in place, animate bounded centering with reduced-motion support, and cancel motion on disposal.
6. Current atlas observations are cross-sectional, with no verified prior-period pair. Market Watch must show neutral “No comparison” rather than invent direction or sparklines.
7. Existing app is Vite + TypeScript and DOM components, not React. Retain the working app shell, Chart.js, Leaflet, Natural Earth, tokens and theme switch. No framework migration or new dependencies.
8. Responsive shell remounts on width changes; retained geography and metric must survive this. Verify 1440, 1024, 768, 390 and 320 in both themes.
