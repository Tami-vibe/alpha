# Service Detail — Call-First Sales Design

**Date:** 2026-12-05  
**Status:** Approved — written spec committed in AlphaBeta (`02a0b67`); confirm file before implementation plan  
**Scope:** Automotive service detail page UI (AlphaBeta recipe). Telephony DID / forward / SMS+voice is specified as platform follow-on, not required to ship the page UI.

## Goal

Make the service detail page feel premium and safe to buy: one clear Call action, minimal copy, strong proof (price, duration, reviews chip, includes, optional membership tile). Remove WhatsApp and day/time friction from the hero.

## Product locks (from design approval)

- **Call-first:** one primary CTA (`Chiama`). No WhatsApp on this page.
- **No day/time fields** in the hero (scheduling happens after contact).
- **Declutter:** remove long price disclaimer paragraph, optional-day helper, stacked notice under CTAs; replace with one short trust line under Call.
- **Reviews:** compact stars + score chip (`4,8 · Google`), not a bare text link. Rules: `gbpUrl` present → chip links to Google; generated demo without `gbpUrl` → sample chip (no fake schema); live non-generated without `gbpUrl` → hide chip. **no AggregateRating JSON-LD** until real review data exists.
- **Estimate:** removed from this hero only (one Call button). Estimate remains available on its own page / other sections.
- **Highlights:** up to 4; 4th optional **Membership Discount** with brand/accent background; owner can delete via existing highlights editor.
- **Includes:** keep “Cosa è incluso” below the fold.
- **Breadcrumbs:** stay in the hero (compact trail).

## Hero composition

1. Breadcrumb: Home / Servizi|Catalogo / {service name}
2. Eyebrow (existing; keep “Esempio di intervento” when generated)
3. H1 + one lead line
4. Price + duration on one line (`da €129 · 2 ore`) — no multi-sentence disclaimer under price
5. Reviews chip (when GBP URL present, or sample on generated demos)
6. Single primary button: **Chiama**
7. One trust line: e.g. `Ti rispondiamo noi · Se non rispondiamo, ti richiamiamo`

### Call click (UI contract)

On Call click / navigate intent, record lightweight context for the future voice layer:

- `project` / shop identity (already on site)
- `serviceId`
- area / city if available on shop
- `page: service-detail`
- `source: call`

**Href today:** `tel:` to the number shown for the shop. When platform tracking numbers exist later, the href becomes the AlphaBeta DID while forward target remains the shop; UI shape does not change.

## Highlights row

- Parse existing `highlights` (`·`-separated), max 4.
- Indices 0–2: existing surface/border cards.
- Index 3 (if present): accent/brand fill, on-accent text and icon contrast — reserved for membership / offer emphasis (seed copy e.g. `Sconto membership`); deleting that highlight line removes the tile.

## Explicitly out of scope (this UI ship)

- WhatsApp CTAs on service detail
- In-page chatbot
- Day/time picker
- Owner lead inbox / KPI dashboard UI
- Carrier DID provisioning, call forward, SMS+voice automation (platform follow-on)
- Beauty vertical
- Fabricating AggregateRating in public JSON-LD

## Platform follow-on (documented, not blocking UI)

Italian Automotive DID → receive call → attribute from click context (which of N sites + service) → forward to that shop → on no-answer: Italian SMS + voice (“grazie, ti richiamiamo”). KPIs: calls, missed, callbacks, by site/service.

## Success criteria

- Visitor sees price, duration, trust chip, one Call button — no form homework in the hero.
- Owner can remove membership highlight and connect Google reviews without code.
- Page remains honest: sample stars only where demos require them; schema stays clean until real ratings exist.

## Primary files (implementation)

- `AlphaBeta/automotive/src/pages/ServiceDetail.tsx`
- `AlphaBeta/recipes/automotive-layout.css` (membership highlight + chip spacing)
- `AlphaBeta/platform/document.go` `serviceSamples` (optional 4th highlight seed)
- Call-intent helper next to existing `leadIntent` / shop helpers if needed

## Non-goals for polish

Do not reinvent Global Design icon systems, related-services tail, or Estimate page in this change unless Call routing requires a tiny shared helper.
