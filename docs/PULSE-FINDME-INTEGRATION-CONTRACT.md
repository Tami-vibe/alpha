# Pulse → FindMe Radar: proposed private integration contract (not active)

Pulse is the reference source for automotive business research, while FindMe Radar remains authoritative for participation, consent, appointments, CRM, payments and support.

## Scope and eligibility
- Initial jurisdiction: Italy Lombardia (`IT-REG-03`), with Milano-first release gate.
- Do **not** treat Pulse `verified` (VAT evidence and name match) as FindMe `Confirmed` (business onboarding and explicit consent).
- Default source tier `verified`; permit `crosschecked` only after separately reviewing evidence. Do not publish unverified businesses as participants.
- Classify only substantiated automotive categories; exclude irrelevant listings from matching results.
- Honor redistribution licenses and source-attribution requirements before any commercial reuse.

## Proposed internal API (future implementation)
`GET /internal/integrations/findme/v1/listings?region=IT-REG-03&tier=verified`

A server-to-server HMAC signature should cover method, canonical path/query, timestamp, nonce and body hash, with a distinct key from the Pages account API secret. Reject stale requests and repeated nonces; store signatures and key versions securely.

Return a versioned immutable snapshot containing:
- Pulse UUID, business legal/display name, service categories with evidence, address, municipality, postal code, coordinates;
- published phone and website only where license permits, source identifiers, source timestamp, verification tier, operational-status evidence and data license;
- per-row checksum, snapshot checksum, generatedAt, schemaVersion, source URL and attribution.

Exclude Pulse accounts, email addresses (unless explicitly licensed and approved), passwords, raw personal research, and FindMe operational records.

## Import and reconciliation
1. Pull a signed snapshot; validate schema, counts, provenance and checksum.
2. Deduplicate by stable UUID, business identifier/address and spatial proximity; flag merges for review.
3. Stage without overwriting FindMe's existing user-entered, verified or consented records.
4. Show searchable businesses as directory-only until separately onboarded and confirmed by FindMe.
5. Roll out Milano first, check automotive category quality and search relevance, then wider Lombardia.
6. Archive previous snapshot for rollback; log additions, changes and removals.
7. Add freshness and source-status labels. Never infer opening hours, service availability, bookings or active partnerships.
8. The flow is Pulse → FindMe directory only; never send owner data, calls, messages, CRM, bookings or payments back to Pulse.

**Not in this branch:** live integration endpoint, secrets, deployment, imports or new data publication. This document is the interface proposal for later approval.
