# Service Detail Hero Polish Implementation Plan

> **For agentic workers:** Implement task-by-task. Steps use checkbox syntax.

**Goal:** Photo-only Premium service hero, proof-bar separators, Tagliando lead + includes rewrite.

**Architecture:** CSS-only chrome on shared Premium hero; Tagliando content via seed samples + live Chiavari project data.

**Tech Stack:** CSS (`automotive-layout.css`), Go (`document.go`), JSON seed, Vite Dist rebuild.

---

### Task 1: CSS photo-only + separators
- [ ] In `recipes/automotive-layout.css`, disable `.ab-service-hero-art::before/::after`; collapse plate offset (`--ab-hero-n: 0`).
- [ ] Add hairline `border-left` on `.ab-service-proof-bar>li+li` at desktop (and sensible 2-col).

### Task 2: Tagliando copy seeds
- [ ] Update `serviceSamples["tagliando"]` includes in `platform/document.go`.
- [ ] Update tagliando `description` in `recipes/automotive.json`.

### Task 3: Live Chiavari project
- [ ] Patch head revision services card for tagliando description + includes.

### Task 4: Build + verify
- [ ] `npm run build` in automotive; confirm Dist CSS; hard-refresh Tagliando preview.
