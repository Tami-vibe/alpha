# Unslop polish — Design

**Date:** 2026-11-20  
**Status:** Approved (Option 1 — skill + shared-system polish)

## Goal

Install [heydamir/unslop](https://github.com/heydamir/unslop) as a project skill and run **polish mode** across Alpha Digital marketing UI so AI-slop tells are removed while the existing brand stays intact.

## Locked decisions

| Decision | Choice |
|----------|--------|
| Approach | Option 1 — skill install + shared-system polish |
| Intensity | Polish mode (keep brand; fix slop only) |
| Scope | All marketing pages |
| Pulse | Shared chrome may inherit; Pulse content, charts, KPIs, Pulse-only UI frozen |
| Brand keep | Signal red, pixel icons, type stack, dark/light sections, globe as primary moment |

## Architecture

1. Vendor unslop into `.cursor/skills/unslop/` (skill + references; keep CC-BY-4.0 credit).
2. Audit home against unslop signs; fix shared tokens/chrome first.
3. Light page-level CSS/HTML polish on marketing pages.
4. Do not edit Pulse data modules, charts, KPIs, or Pulse-only styles beyond unavoidable shared inheritance.

## Pass order (polish)

Spacing → color (remove decorative glows/washes) → icons/chrome → type/layout restraint → details/motion restraint.

## Non-goals

- New design system or framework
- Full nine-pass visual reinvention / new “direction” brand
- Pulse content redesign
- Story video / paid image generation
- Commits unless explicitly requested

## Done criteria

- Unslop skill present under `.cursor/skills/unslop/`
- Marketing slop signs from audit cleared or explicitly waived
- Brand intact; Pulse data UI untouched
- Desktop + mobile remain usable (existing breakpoints; frontend-verification checklist)

## Audit (polish pass)

| Sign | Where | Fix |
|------|-------|-----|
| Blue/signal radial color washes behind hero | `site-next/src/pages/home/style.css` `.hero-backdrop::before` | Neutral lift + dot grid only |
| Colored glows on legend keys | `.hero-legend-supply` / `-demand` | Solid keys, no glow |
| Glass + multi-layer shadow on data cards | `.hero-data-card` | Quiet surface + hairline |
| Violet/cyan pastel blobs on capability cards | `capability-canvases.ts`, `capabilities/backdrop.ts` | Neutral + soft signal tints |
| Pastel page wash on approach scroll | `motion/secondary.ts` | Quiet neutrals + signal soft |
| Violet in scattered-attention trio | `scattered-attention.ts` | Grey + blue + signal (no violet) |
| Hover scale + glass on story toggle | `.hero-story-toggle` | Color/surface hover only |

**Waived (brand / moments):** mono uppercase kickers; live signal pulse; globe; footer wordmark ramp; Pulse charts/KPIs/data; header frosted nav.
