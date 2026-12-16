# Pulse Platform Implementation Plan

> **For agentic workers:** Implement task-by-task. Prefer StrReplace on existing Pulse files.

**Goal:** Premium themed Pulse UI, interactive verified atlas, reusable data-platform API — on the current Vite + Chart.js stack.

**Architecture:** Keep `site-next/src/pages/pulse/` as the dashboard. Extract typed publish/query helpers under `site-next/src/pulse/data-platform/`. Publish static `/pulse/api/v1/*.json` from existing verified modules. Theme via existing site `.theme-dark` / `.theme-light`.

**Tech Stack:** Vite, TypeScript, Chart.js, CSS variables, GitHub Actions, node:test

---

### Task 1: Theme toggle + chart palette

**Files:**
- Modify: `site-next/src/pages/pulse/style.css`
- Modify: `site-next/src/pages/pulse/charts.ts`
- Modify: `site-next/src/pages/pulse/icons.ts`
- Modify: `site-next/src/pages/pulse/index.ts` (topbar)

- [ ] Dark Pulse tokens under `html.theme-dark`
- [ ] Sun/moon toggle persisted in `localStorage`
- [ ] `syncChartPalette()` reads CSS vars before remount

### Task 2: World atlas on Overview

**Files:**
- Create: `site-next/src/pages/pulse/atlas.ts` (adapts PLACE_CODE + timeseries)
- Modify: `index.ts` Overview + mount hooks
- Modify: `style.css` atlas layout

- [ ] Metric selector from verified series only
- [ ] Country click updates linked KPI panel
- [ ] Unavailable-data state for missing countries

### Task 3: Data platform + v1 API

**Files:**
- Create: `site-next/src/pulse/data-platform/**` (named by user)
- Modify: `scripts/fetch-pulse.mjs` / add publish script
- Create: `.github/workflows/pulse-refresh.yml`
- Publish: `site-next/pulse/api/v1/*.json`

### Task 4: Quality

- [ ] `npm run typecheck` / `build` in site-next
- [ ] node:test for API serializers + theme helpers
- [ ] PASS/FAIL report in `docs/PULSE-PLATFORM-QA.md`
