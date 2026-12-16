# Automotive WordPress theme fidelity

## Import into an existing WordPress theme

Imported pages use your site's header and footer. Only the page content comes from the Builder. The standalone AlphaBeta theme provides the full site design, including the kit header and footer.

Install the exported theme ZIP and leave the customer’s theme active. Sites with the editor integration can open Tools → Import AlphaBeta pages, preview a package and choose Yes or No before confirming. The package README includes the equivalent WP-CLI command. The preview prints the active theme, page count and media count before confirmation. The import creates editable drafts, installs local media, and keeps the site's current homepage. A second import of the same package preserves previously imported pages.

A request form uses an administrator-configured WPForms Lite form. Cookie preferences use the site's configured Complianz integration. The package checks required integrations before creating pages. The standalone HTML worksheet stores a local draft unless the owner has configured a submission destination.

The classic-theme editor integration targets Astra, GeneratePress, Kadence, Neve and OceanWP. The block-theme path uses native Global Styles. See the current browser measurements in [the Phase 1 release record](COMMERCIAL-RELEASE.md). Hosting constraints, a sidebar and the width of the theme's page template can change the available space.

**Phase 2 backlog.** Offer a per-page choice to use the kit header and footer during import. Extend editor integration coverage based on customer demand. Preview proposed CTA and column migrations individually and apply them only with the customer's approval.

## Earlier standalone Automotive release


Release `2.0.5a8ffcbeee` passed the Rossi homepage comparison in Chrome 158.0.8127.88 on November 24, 2026. The hosted site, independently served HTML and WordPress had identical measured bounds for all nine sections and their main headings at 1440, 768 and 390 px. Header height was 65 px on all three sites. The WordPress footer was 3.8 px taller at tablet width and 8.2 px taller on mobile.

The comparison used the published QA project `5f4e9ac5ea0c51a803d1f90824b12c6ffba7878d84adb707`, revision 3 of `auto/repair/alpha@1`. Its saved website has the same authored content as the original Rossi revision 7, as recorded in the preceding portability release. All editing and submission tests used disposable installations and project state.

## Open the results from Terminal

```sh
cd "/Users/panda/Alpha Digital site/AlphaBeta"
open -a "Google Chrome" "http://127.0.0.1:9590/"
open -a "Google Chrome" "http://alphabeta.localhost:8580/s/5f4e9ac5ea0c51a803d1f90824b12c6ffba7878d84adb707/"
open -a "Google Chrome" "http://127.0.0.1:9585/fidelity/index.html"
open evidence/wordpress-fidelity/comparison-{1440,768,390}.jpg
open -R evidence/wordpress-fidelity/rossi-wordpress.zip
```

The Gutenberg homepage editor is at `http://127.0.0.1:9590/wp-admin/post.php?post=4&action=edit`. Use the disposable account `admin`. To copy its local password, run `pbcopy < .local/portability-qa/fidelity/login.txt`. Local demo URLs require the QA processes to be running. The screenshots and ZIP work independently of them.

## Observed defects and corrections

| Area | Before | Release |
|---|---|---|
| Header and Hero | Desktop header was 82 px. The Hero headline computed to weight 700. The Gutenberg canvas positioned the image beside the text. | Grouped brand, core Navigation and native CTA. Restored the 65 px header, shared Hero height, 900-weight Outfit headline and recipe scrim. The original layout uses the same Image captions and grid tracks in the editor and on the front end. |
| Overview, area, reviews and closing CTA | Treating headings, body and media as separate grid items broke their grouping. The desktop overview was 530.3 px tall in WordPress and 413 px in the reference. | Related text stays in one editable Group. The recipe controls the section insets, two-column breakpoint, overview crop, CTA alignment and background. All four section bounds matched. |
| Services | Each Query result placed a large featured photo above the title. At 1440 px the first card was 351.9 px tall. | Each service Page supplies the canonical title, excerpt and destination to Query Loop, Post Title, Post Excerpt and Read More. The homepage uses the original Phosphor service glyphs and 40 px icon boxes. Detail Pages retain their featured photos. |
| Process and FAQ | Desktop Process was 449.8 px tall against 584.3 px. FAQ lost the separate heading column. Core and browser box sizing affected padded rows. | Editable step Groups reproduce the numbered process. Core Details sits beside a sticky heading on desktop and below it on mobile. Scoped border-box sizing keeps row padding inside the intended height. |
| Gallery | Visible captions enlarged the tiles. A desktop tile was 345 px tall against 303.5 px. | The same local photos use the recipe’s centered 4:3 crop, native Image blocks and accessible descriptions. Six tiles are initially visible. The reveal control exposes the remaining six and transfers keyboard focus. |
| Footer | The original WordPress desktop footer was 174 px tall against 286 px. Its tablet footer collapsed to 106.8 px against 393 px. | A shared template part groups brand, contact details, business hours and the copyright row. Owners can edit each group. |

## Design contract and measurements

The saved Website supplies the seven palette entries and its heading and body font families. The Automotive renderer and the theme both package local Outfit and Roboto fonts. The shared recipe stylesheet carries the spacing unit, 80 rem container, 42 rem copy width, responsive gutters, section insets, band gaps, heading metrics, image proportions and 1 px grid rules. WordPress maps saved values to theme.json v3 presets and uses scoped block styles for card states, scrims, crops, responsive composition and square buttons. The layout inspector reads the same allowed modes as the AlphaBeta editor. Colors and inline typography chosen on a block take precedence in the tested Gutenberg edits.

| Measurement | 1440 px | 768 px | 390 px |
|---|---:|---:|---:|
| Hero height, all public outputs | 712 | 712 | 712 |
| Hero headline size / line height, px | 72 / 75.6 | 46.4 / 48.72 | 36 / 37.8 |
| Service / Process / Gallery columns | 4 / 3 / 3 | 3 / 3 / 3 | 2 / 1 / 1 |
| First service card height, WordPress before → release | 351.9 → 205 | 309.5 → 238 | 306.7 → 230 |
| First gallery tile height, WordPress before → release | 345 → 303.5 | 236 → 182 | 330.5 → 264 |
| Footer height, hosted and HTML / WordPress, px | 286 / 286 | 393 / 396.8 | 531.3 / 539.5 |

In the release, heading bounds, color, font family, weight, size and line height matched the hosted reference for all nine sections. The public screenshots show the same order and first slide. Gutenberg screenshots include its page title, toolbar and inspector. Desktop editor canvas width was 1160 px in a 1440 px browser. The 768 and 390 px browser widths gave equal-width editor canvases.

## Fresh verification

| Check | Result and coverage |
|---|---|
| Build | PASS. Go binary build, full Go tests and vet, frontend TypeScript check and Vite production build. Vite reported its existing large JavaScript chunk warning. |
| Theme installation | PASS. WordPress 7.1.5 activation and import, followed by replacement with the delivered ZIP. Fresh WordPress 6.6 activation and import of the same release with identical extracted files. Both installed 13 Media Library attachments. |
| Native content | PASS. On 7.1.5 every nested homepage block parsed as valid. Hero, overview, services, process, gallery, area, FAQ, reviews and booking each accepted an edit that survived save and reload. Service title edits appeared on the homepage, directory and detail Page. |
| Owner control | PASS on 6.6 and 7.1.5. Both shared parts accepted Site Editor edits. The native Inspector switched Services to two columns. Changing a heading’s color and size, replacing a Hero image and changing the booking link all affected the public site. The test restored the original content. |
| Update and authorization | PASS. WordPress’s upload-and-replace flow preserved edited header, footer and service title on 7.1.5. Subscriber import was rejected. An invalid administrator nonce returned 403. Second-tenant project, revision and export reads were rejected. Private draft and hidden content stayed out of both published exports. |
| Navigation and actions | PASS. Chrome keyboard events opened the mobile menu, closed it with Escape and restored focus. Enter selected a Hero slide, toggled playback, opened FAQ, revealed the gallery and followed a service link. The configured WordPress, hosted and HTML forms received a local test receipt. The unconfigured form displayed its unavailable state. |
| Rendering and assets | PASS for website assets. No horizontal overflow or broken images across the three public outputs. WordPress images had width, height, srcset and sizes. Public WordPress enqueued one recipe stylesheet and one interaction script. The editor-only script was absent. Chrome’s implicit favicon request returned 404 on the hosted and independent HTML origins. |
| Accessibility and performance | Lighthouse 12.8.2 mobile simulation on local WordPress scored 100 accessibility and 91 performance. FCP 1.8 s, LCP 3.4 s, total blocking time 0 ms, CLS 0. The first Hero image was discoverable in the initial HTML with high fetch priority. Across the three WordPress screenshot runs the largest observed layout-shift score was 0.00026. These are laboratory measurements. |

The baseline screenshots and all release results above were produced during this mission. Earlier WordPress and outage test results remain in PORTABILITY.md. The isolated offline HTML navigation checks also exercised the existing unconfigured fixture.

## Differences and limits

- Core Navigation uses WordPress’s accessible modal and the site’s WordPress language settings. Core Details can keep multiple answers open. The WordPress Hero adds a pause button and honors reduced motion. The editor exposes all Gallery blocks for editing.
- Secondary text on the dark sections uses higher contrast. The footer’s editable paragraphs wrap differently at narrower widths. The copyright line is editable text and omits the reference’s automatic year.
- Theme replacement preserves WordPress-owned content. Older Pages and custom template parts keep their existing block structure. Applying the new grouping to an already edited installation requires an owner-directed change in the Site Editor.
- The visual comparison covers the saved Rossi homepage. Service consistency, form behavior and one alternate layout were exercised. Every layout permutation, secondary-page pixel parity, assistive-technology combinations and field Core Web Vitals remain unverified.
- The delivered Rossi ZIP contains the fixture’s configured localhost test endpoint. A test receipt records acceptance in the disposable project. It does not deliver a message to an actual workshop.

## Files and evidence

Modified source files are `recipes/registry.go`, `automotive/src/index.css`, `automotive/src/components/HeroSection.tsx`, `platform/wp_native.go`, `platform/wp/native.css`, `platform/wp/native.php`, `platform/wp/interactions.js`, `scripts/chrome-smoke.mjs` and `scripts/portability-smoke.mjs`.

Added source files are `recipes/automotive-layout.css`, `platform/wp/layouts.js`, `platform/wp/recipe-icons.css`, `platform/wp/Phosphor-LICENSE.txt` and `scripts/fidelity-smoke.mjs`. The prior native exporter, shared Website model, service Pages, seed-once importer, recipe assets and Chrome harness remain the foundation.

This report is WORDPRESS-FIDELITY.md. Under `evidence/wordpress-fidelity/`, each of `before/` and `after/` contains `metrics.json` and the 12 JPEGs named `{hosted,html,wordpress,gutenberg}-{1440,768,390}.jpg`. The same directory contains the three `comparison-{1440,768,390}.jpg` sheets, `regressions.json`, `lighthouse.json`, `rossi-wordpress.zip` and `SHA256SUMS`. Private QA state and disposable installation credentials remain in the ignored .local directory.
