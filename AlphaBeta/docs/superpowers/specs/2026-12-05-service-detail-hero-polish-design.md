# Service Detail Hero Polish — Tagliando

**Date:** 2026-12-05  
**Status:** Approved  
**Scope:** Premium service detail hero chrome (all services) + Tagliando-only lead/includes copy.

## Locks

- **Art:** Photo only. Keep diagonal clip. Remove blue/gold vector plates (`::before` / `::after`).
- **Proof bar:** Keep four chips; hairline vertical separators between items (not after the last).
- **Tagliando lead** (`description`): Manutenzione programmata secondo le indicazioni della casa madre: oli, filtri e controlli di sicurezza, con report chiaro prima di riconsegnarti l’auto.
- **Proof chips:** unchanged (Controllo in 50 punti · Olio e filtri inclusi · Pronto in giornata · Sconto membership).
- **Cosa è incluso** (2 columns, Tagliando only):  
  Livelli e tenute (olio, refrigerante, lavavetri) · Stato pastiglie/dischi e pressione pneumatici · Luci, tergicristalli e spie cruscotto · Batteria e cinghie a vista · Reset spia servizio e scadenza prossimo tagliando · Scheda intervento firmata in officina
- No overlap between lead, chips, and includes. Other services keep their own page copy.

## Approach

Shared CSS in `recipes/automotive-layout.css`. Tagliando copy in `platform/document.go` samples + `recipes/automotive.json` description + live Chiavari revision patch.
