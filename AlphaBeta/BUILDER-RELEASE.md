# AlphaBeta Website Builder release

Verified November 24, 2026 in Chrome 158.0.8127.88. Garage Aurora and Ricambi Dora are two new Automotive projects generated from different briefs. Both have independently served HTML exports and native WordPress sites. The tested workflows pass. Overall acceptance is **PARTIAL** for exhaustive control and accessibility coverage. Automotive is the single verified recipe.

## Open the demos on this Mac

Paste this into Terminal. Use the account `owner` and paste the copied password into the dashboard login. Both public sites open without signing in.

```sh
cd '/Users/panda/Alpha Digital site/AlphaBeta'
sed -n 's/^Password: //p' .local/unified-qa/access.txt | tr -d '\n' | pbcopy
open -a 'Google Chrome' 'http://app.alphabeta.localhost:8680/'
open -a 'Google Chrome' 'http://alphabeta.localhost:8680/s/5bef45f7f7dc062b39036bb879a3428eb301211742f144c0/'
open -a 'Google Chrome' 'http://alphabeta.localhost:8680/s/1c90f5fbc823b8451984e57f9024eb2df2ea880aa90c5bf3/'
```

| Project | Workspace | Independent HTML | WordPress |
|---|---|---|---|
| Garage Aurora | [Overview](http://app.alphabeta.localhost:8680/#overview-5bef45f7f7dc062b39036bb879a3428eb301211742f144c0) · [Editor](http://app.alphabeta.localhost:8680/editor/5bef45f7f7dc062b39036bb879a3428eb301211742f144c0) | [Appointment site](http://127.0.0.1:9685/appointment/) | [7.1.5](http://127.0.0.1:9691/) |
| Ricambi Dora | [Overview](http://app.alphabeta.localhost:8680/#overview-1c90f5fbc823b8451984e57f9024eb2df2ea880aa90c5bf3) · [Editor](http://app.alphabeta.localhost:8680/editor/1c90f5fbc823b8451984e57f9024eb2df2ea880aa90c5bf3) | [Catalog](http://127.0.0.1:9685/catalog/) | [7.1.5](http://127.0.0.1:9690/) · [6.6](http://127.0.0.1:9692/) |

Both sites publish revision 1. The later editor revisions are available in history. The published snapshots retain the copy generated at creation. Subsequent generator refinements apply when creating new projects. The catalog Gutenberg editor is at `http://127.0.0.1:9690/wp-admin/post.php?post=4&action=edit`. Its local account is `admin`. Use `pbcopy < .local/unified-qa/catalog/login.txt` to obtain its password.

```sh
open evidence/unified-builder/application-before-after.jpg
open evidence/unified-builder
open -a 'Google Chrome' 'http://127.0.0.1:9685/catalog/' 'http://127.0.0.1:9690/'
(cd evidence/unified-builder && shasum -a 256 -c SHA256SUMS)
```

If the app has stopped, run `ALPHABETA_STATE="$PWD/.local/unified-qa" python3 scripts/dev.py up` from this project root. Keep that Terminal window open. If the independent static server has stopped, run `python3 -m http.server 9685 --bind 127.0.0.1 --directory .local/unified-qa/static` from the same root in another window. The exported HTML ZIPs also work after extraction into an empty directory on an independent static server. To use a theme on a fresh WordPress installation, upload and activate the WordPress ZIP and run **Tools → AlphaBeta pages → Install site pages**. Local conversion receipts require the configured QA sink and authorized origin.

## Implementation and ownership

The gateway on 8680 serves the signed-in shell and routes app and public-site origins. Projects on 8681 owns the SQLite database, authorization checks, revisions, published pointers and test receipts. The generator on 8682 composes a Website. The renderer on 8683 creates previews, public sites and export packages. The editor on 8684 serves the editing application. Projects remains on the hosted publication path. All five roles retain independent configurations, health checks, resource settings and timeouts. The generator and editor can stop while dashboard reads and existing publications continue.

The versioned Website carries page order, section identity, variants, content, media, actions, token references and recipe identity. Projects retains immutable revisions. HTML and WordPress read the published projection. The existing Pandino-derived frontend, XX-inspired section and layout concepts, Go service boundaries, media authorization, native WordPress installer and portable HTML entry points remain the foundation. This release adds registry-driven composition, shared application styling, publication of selected revisions, and a shared location renderer. Reference project files are external to the running application.

## A. Section registry and generation

| Marketing purpose | Registry types and supported arrangements |
|---|---|
| Value proposition | Hero with original three-image, centered or split arrangements |
| Product and service discovery | Services in original, two-column, three-column or alternating arrangements. Shared offers supply directory and detail pages. Stock is a reference-page type. |
| Benefits, trust, comparisons and pricing | Overview and About support business introduction. Insurance is a reference type. Supplied benefits, credentials, comparisons and pricing use editable text bands. |
| Process, portfolio and objections | Process and FAQ each have original and stacked arrangements. Gallery has original and two-column arrangements. |
| Reviews | Editable reviews text, including a supplied testimonial |
| Location | Area, map and reference locality details |
| Contact and conversion | Contact, estimate request and closing booking or quote CTA |
| Site-wide and imported | Header, footer, legal, consent and imported HTML regions |

The editor can insert Hero, Services, Overview, Process, Gallery, Text, Reviews, FAQ, Area, Map and Booking. Other registered types serve shared, reference, imported or detail pages. The registry declares adapter support, editable fields, media, behaviors and compatible layouts. [Section registry](platform/ui/sections.json) · [XX source inventory](BUILDER-MILESTONE.md#xx-catalog-inspected)

Garage Aurora’s brief selected two services, a two-column service band, appointment preparation, area, FAQ and a request CTA. Ricambi Dora’s brief supplied two products, a price statement and coordinates. Its site adds a compatibility guide, a map and a pricing band. Estimate briefs can lead with services, examples and process. Labeled product and service lists can coexist. The generator uses rules, known offering aliases and supplied facts. Unknown prices, times and availability require confirmation. It does not geocode or verify business claims.

## B–D. Editor, application and maps

The editor retains page and section navigation on the left, the editable live website in the center, and content and style properties on the right. Direct text and card edits, image replacement, layout selection, theme values, page and section operations, undo, save, restore and publishing operate on the project document. An owner can republish an older saved revision while keeping later work in the editor. A stale request returned 409.

The shell uses the existing αβ mark, system typography, 8 px spacing unit, 7 px control radius and visible 2 px keyboard focus outline. Forest green identifies primary actions. Neutral surfaces and distinct success, warning and error colors have light and dark tokens. Appearance can follow the system or a local account-screen preference. Login, workspace navigation, generation, project overview, editor, import/export and revision controls share these styles. Customer websites retain their own palettes, typography and responsive recipe. [Application comparison](evidence/unified-builder/application-before-after.jpg) · [Dark dashboard](evidence/unified-builder/dark-dashboard.png) · [Mobile generation](evidence/unified-builder/generate-mobile.png)

Pulse uses Leaflet and local Natural Earth boundaries in `site-next/src/pages/pulse/atlas.ts` and `coverage-map.ts` under the Alpha Digital site workspace. Its business list also supports configured PMTiles/Protomaps sources. FindMe Automotive uses Mapbox GL JS 3.9.4, Mapbox Standard and a project-specific public token. AlphaBeta reuses Pulse’s Leaflet path for generated locations. The default bundles regional boundaries locally. It works offline, places a marker at supplied coordinates and can draw a radius in kilometers. Owners can change zoom, radius, coordinates and provider. The directions link opens an external service. The legacy reference map retains its existing provider.

Leaflet 1.9.4 uses BSD-2-Clause. The redistributed world-atlas geometry carries its ISC notice and Natural Earth attribution. Both license notices ship in the exports. Optional OpenStreetMap street tiles require internet, visible attribution and a valid referrer. The adapter sends the origin and Chrome loaded real tiles. The public endpoint has a best-effort usage policy and forbids bulk offline prefetching. Commercial deployment with contractual capacity needs a suitable provider agreement or operator-managed tiles. A Mapbox integration would require its own account, terms and token. [Leaflet notice](automotive/public/licenses/Leaflet.txt) · [World Atlas notice](automotive/public/licenses/world-atlas.txt) · [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/) · [Mapbox documentation](https://docs.mapbox.com/mapbox-gl-js/guides/)

## E–F. Compatibility and fresh acceptance

| Check | Result |
|---|---|
| Build | PASS. Go build, uncached full Go tests, vet, TypeScript check and Vite production build. Vite reports a large JS chunk of approximately 770 KB before compression. |
| Generation and editing | PASS for both briefs and exercised controls. Chrome edited a Hero and service card, selected a layout and palette, changed media, saved, reloaded, restored, and published. All 11 insertable types could be added and undone. Page create/rename/remove and section hide/reorder/duplicate/remove were exercised. |
| Publication and tenant access | PASS. Republished catalog revision 1 while its head stayed at 2. Stale publication returned 409, anonymous API access 401, and second-tenant project, revision, export and publication requests 404. |
| HTML | PASS. Served on an independent origin. Both offers’ detail pages on each site loaded with photos while AlphaBeta requests were blocked. The HTML ZIP importer accepted the sanitized fixture, including supported CSS, images, navigation and editable content. Private backup restore created a distinct unpublished project with the same pages. |
| WordPress | PASS. Both themes activated on disposable 7.1.5 installations. All nested homepage blocks were valid. Edited headings survived save/reload and ZIP replacement. The catalog’s editable location radius persisted and rendered. A fresh catalog installation on 6.6 passed block validation, edit, save, reload and frontend map checks. The theme replacement test ran on 7.1.5. |
| Conversion | PASS. The catalog received a synthetic test receipt on all three outputs. Each appointment form reported an unavailable destination. Go tests cover disallowed origin, missing consent, identical retry, conflicting request ID and a disabled sink. One receipt remained after replay. |
| Responsive geometry | PASS. Eighteen public homepage views across 390, 768 and 1440 px. The 65 px header and 712 px Hero matched across outputs. All six appointment and eight catalog section heights matched at integer-pixel measurement. Catalog H1 measured 36, 46.4 and 72 px respectively. No homepage horizontal overflow. |
| Public navigation | PASS for 33 same-origin page and route visits across both demos and all three outputs. Chrome visited each directory, request page and offer detail and decoded the images it found. External directions destinations were not crawled. |
| Workspace accessibility | PASS for keyboard navigation into generation and overflow on dashboard, generation, import/export and account at all three widths. Thirteen core text/background pairs per appearance cleared WCAG AA’s 4.5:1 normal-text threshold. The minimum was 5.73:1 in light mode and 8.77:1 in dark mode. Whole-screen and assistive-technology coverage remains open. |
| Service isolation | PASS. Chrome opened the dashboard and published catalog map with generator and editor stopped. Generation and the editor returned 503. All five roles returned healthy after restart. |
| Files | Four ZIPs passed integrity checks. SHA256SUMS covers screenshots, packages, machine-readable evidence and the changed-files inventory. |

The hosted and HTML sites use the same Automotive frontend and local assets. WordPress uses core Group, Heading, Paragraph, Image, Navigation, Query and Details blocks, editable Pages and shared template parts. Pricing and other supplied fact bands are native headings and paragraphs. The new dynamic `alphabeta/location` block exposes its own location fields. The estimate form uses the theme’s request shortcode. WordPress-side edits belong to the WordPress installation. Legacy reference-only sections can require the existing recipe fallback. Restricted HTML import recognizes simple structured regions and retains supported markup. Executable scripts, arbitrary CSS, complex external applications and general WordPress reverse import are outside its contract. [Earlier detailed portability matrix](PORTABILITY.md)

## Coverage and production limits

- This mission measured the two new sites. The previous release verified the original Rossi reference, individual section edits, template parts, font and image changes, and mobile Lighthouse results. Its numbers are historical. Pixel comparisons for all possible edited variants and a full assistive-technology matrix remain open. [Earlier WordPress fidelity report](WORDPRESS-FIDELITY.md)
- The locally bundled atlas supplies regional context. Street detail requires an online source. The catalog is an inquiry flow and the appointment site requests a preferred time. Inventory, payment and live scheduling require separate integrations.
- Production launch still requires production identity, TLS, operational secrets management, database backup and recovery, monitoring, and a consented delivery destination with retention and abuse controls. These demos use synthetic local receipts. The gateway, projects store and renderer remain availability dependencies for hosted sites.
- The full implementation and delivery file list is in [changes.txt](evidence/unified-builder/changes.txt). [Acceptance evidence](evidence/unified-builder/) includes individual original-resolution screenshots, machine-readable browser results and all four export packages.
