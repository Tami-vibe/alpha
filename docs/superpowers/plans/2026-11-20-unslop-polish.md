# Unslop polish Implementation Plan

> **For agentic workers:** Execute task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Install heydamir/unslop as a project skill and polish marketing UI (Pulse content frozen).

**Architecture:** Vendor skill under `.cursor/skills/unslop/`. Audit home for slop signs. Patch shared CSS/chrome first, then light marketing page fixes. Do not modify Pulse charts/KPIs/data UI.

**Tech Stack:** Vite multi-page `site-next`, existing CSS tokens, GSAP; unslop skill (CC-BY-4.0).

---

## File map

| Path | Role |
|------|------|
| `.cursor/skills/unslop/**` | Vendored unslop skill + references |
| `site-next/src/styles/base.css`, `layout.css` | Shared chrome / spacing |
| `site-next/src/colors/studio.css` | Color tokens |
| `site-next/src/pages/home/style.css` | Home slop (glows, etc.) |
| `site-next/src/pages/**/style.css` (non-pulse) | Page polish |
| `site-next/src/pages/pulse/**` | **Do not edit** (content/charts/KPIs) |

---

### Task 1: Install unslop skill

**Files:**
- Create: `.cursor/skills/unslop/` (from upstream `skills/unslop/`)

- [x] **Step 1:** Copy `heydamir/unslop` → `.cursor/skills/unslop/`
- [x] **Step 2:** Confirm `SKILL.md` + `references/` present; credit intact

### Task 2: Audit marketing surfaces

- [x] **Step 1:** Read unslop `references/signs.md`; list findings with file paths (home + shared)
- [x] **Step 2:** Skip Pulse-only styles/content

### Task 3: Shared + home polish

**Files:**
- Modify: shared CSS / home `style.css` as cited by audit

- [x] **Step 1:** Spacing + color (remove decorative glows/washes; keep signal accent)
- [x] **Step 2:** Chrome/type/motion restraint only where audit listed

### Task 4: Cascade marketing pages

- [x] **Step 1:** Apply same token/chrome fixes to non-Pulse page CSS if needed
- [x] **Step 2:** Leave Pulse page modules untouched

### Task 5: Verify

- [x] **Step 1:** Frontend-verification checklist (brand, hero, responsive) — code-level; browser check on request
- [x] **Step 2:** Report what changed; no fabricated PASS

**Commits:** Only if the user explicitly asks.
