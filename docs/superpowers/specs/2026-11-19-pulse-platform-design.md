# Pulse Consumer-Intelligence Platform — Design

**Date:** 2026-11-19  
**Status:** Approved stack (Vite + Chart.js + extracted data module)

## Goal

Upgrade Alpha Digital Pulse into a reusable global consumer-intelligence platform: premium themed dashboard, interactive geographic Overview, and a separated data layer with versioned API — without rewriting the existing Vite app.

## Stack (locked)

| Layer | Choice |
|--------|--------|
| Dashboard | Existing Vite + TypeScript + Pulse CSS (`site-next/src/pages/pulse/`) |
| Charts | Existing Chart.js builders (`charts.ts`) |
| Atlas | SVG equirectangular map + verified country series (no ECharts) |
| Themes | Existing `.theme-dark` / `.theme-light` + Pulse tokens + sun/moon toggle |
| Data | `site-next/src/pulse/data-platform/` wrapping `src/data/pulse*.ts` |
| API | Static versioned JSON under `/pulse/api/v1/` + typed handlers |
| Ingestion | Expand `scripts/fetch-pulse.mjs` + GitHub Action cron |
| Store | Versioned JSON snapshots (Postgres deferred until multi-app writers) |

## Non-goals

- Next.js / React / Tailwind admin starter replacement
- ECharts or TanStack Query
- Fabricating geographic or metric values
- Microservices

## Data rules

- Only verified sources with attribution, period, and `lastUpdated`
- Distinguish actual / estimate / forecast when status is known
- Auto-update = scheduled ingestion of published values, not interpolated invention
- Countries without a verified value show an explicit unavailable state

## Phases

1. Audit (this doc + plan)
2. Light/dark theme + chart palette sync
3. Overview world atlas wired to real series
4. Data-platform module + `/api/v1` publish
5. Quality: tests, build, accessibility, PASS/FAIL report
