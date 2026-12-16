# Service Detail Call-First Implementation Plan

> **For agentic workers:** Implement task-by-task. Spec: `docs/superpowers/specs/2026-12-05-service-detail-call-first-design.md`.

**Goal:** Ship the call-first service detail hero: one Chiama CTA, reviews chip, membership highlight tile, no WhatsApp/day-time clutter.

**Architecture:** Adapt `ServiceDetail.tsx` hero; add `saveCallIntent` beside `leadIntent`; CSS for accent 4th highlight + chip; seed 4th highlight in `serviceSamples`. No telephony backend.

**Tech Stack:** React recipe, existing shop/lead helpers, Go sample seeds, CSS variables (`accent`, `on-accent`).

---

### Task 1: Call intent helper

**Files:** Modify `automotive/src/lib/leadIntent.ts`

- [ ] Add `CallIntent` + `saveCallIntent` writing sessionStorage + `pandino:call` CustomEvent with service, shopName, shopCity, page, source `call`.

### Task 2: Call-first hero UI

**Files:** Modify `automotive/src/pages/ServiceDetail.tsx`

- [ ] Remove form/day/slot, WhatsApp, price disclaimer, estimate submit, stacked notice/GBP text link.
- [ ] Single `tel:` Chiama (hide if no phone); onClick → `saveCallIntent`.
- [ ] Trust line under button.
- [ ] Reviews chip per spec rules (gbp / generated sample / hide).
- [ ] 4th highlight uses membership accent class.

### Task 3: CSS + seeds

**Files:** Modify `recipes/automotive-layout.css`, `platform/document.go`

- [ ] Styles for chip + `.ab-service-highlight-offer` (accent fill, on-accent).
- [ ] Append ` · Sconto membership` to serviceSamples highlights (4th item).

### Task 4: Verify + deploy

- [ ] Vite build; sync renderer-controls; restart 9970 if used.
- [ ] Commit UI changes.
