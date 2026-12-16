# AlphaBeta visual editor

## Universal builder delivery · November 25, 2026

**PASS for the current generated Automotive site.** Officina Nord was generated, customized, saved, reloaded and published at revision 13. Chrome exercised all 17 requested homepage sections and four existing optional entries. HTML and WordPress received the same authored design. Historical and imported documents retain the compatibility limits described below.

### Open on this Mac

Paste into Terminal. Sign in as **owner** and paste the copied password. If sign-in opens the dashboard, run the editor command again.

```sh
cd "/Users/panda/Alpha Digital site/AlphaBeta"
sed -n 's/^Password: //p' .local/unified-qa/access.txt | tr -d '\n' | pbcopy
open -a "Google Chrome" "http://app.alphabeta.localhost:8680/editor/12855add7db0847bdb2f9ae7830f725bdefdb7b4a6acecfd"
```

These commands open the publication, independent HTML, WordPress and the offline evidence gallery.

```sh
open -a "Google Chrome" "http://alphabeta.localhost:8680/s/12855add7db0847bdb2f9ae7830f725bdefdb7b4a6acecfd/"
open -a "Google Chrome" "http://127.0.0.1:9754/" "http://127.0.0.1:9755/"
open -a "Google Chrome" "$PWD/evidence/universal-builder/index.html"
```

To open Gutenberg, sign in as **admin** using the disposable WordPress password.

```sh
pbcopy < .local/unified-qa/universal-delivery/login.txt
open -a "Google Chrome" "http://127.0.0.1:9755/wp-admin/post.php?post=4&action=edit"
```

### Editor and document

The existing AlphaBeta editor has a Go-validated edit contract, a canvas that runs the site's React recipe, independent HTML packaging and a native block-theme exporter. It supported all three delivery targets in Chrome, so it remains the single editor. Simple Mode gives owners content, section actions, preview, media and common appearance and design settings. Advanced Mode exposes detailed layout, palette, typography and translation controls. Mode is local to the editor. Both modes edit the same project and revision.

The library includes Header, Hero, Partner Logos, Services & Products, Why Choose Us, About, Gallery, Customer Concerns, Process, Trust Signals, Reviews, Quote Request, FAQ, Contact, Promotion, Final CTA and Footer. About uses an independent editorial section and Gallery keeps its photo layouts. Workshop overview, Editorial copy, Offer comparison and Map remain available. The recorded inventory includes the ID, edited title and layout exercised for every entry. [Section-by-section results](evidence/universal-builder/universal-editor.json)

Header and Footer are ordered shared sections. Copies retain their own title and layout. Shared sections can move within a global area or across the page content to the other global area. The outline retains hidden sections. WordPress exports the visible shared sequence into editable header and footer template parts. Site Design owns the light and dark logo, favicon, website theme, colors, fonts, scale, spacing, button shape and navigation. Dark and light palettes retain edits when switching themes. The mobile spacing default works with per-section overrides. Owners can add, remove and reorder links to up to eight project pages.

### Fresh verification

| Check | Result |
|---|---|
| Editing and publication | Chrome exercised show, hide, recovery, duplication, movement, content edits, a layout change and mobile spacing for 21 entries. Saved titles survived reload. A shared header copy moved below the page content on both Home and Services. Both uploaded logo variants rendered in their corresponding website themes. [Editor](evidence/universal-builder/universal-editor.json) · [Shared parts](evidence/universal-builder/universal-shared.json) |
| Portable design | At 1440, 768 and 390 px, all edited titles appeared on the hosted site, independent HTML and WordPress. All nine checks found the custom menu order, Georgia headings, the selected accent, the logo and favicon, three services, zero duplicate IDs and no positive horizontal overflow. AlphaBeta domains were blocked for independent HTML. [Cross-format checks](evidence/universal-builder/universal-outputs.json) |
| Mobile navigation | All four links in the edited menu opened from each format's mobile menu. All 12 destinations returned HTTP 200 and rendered a page heading. [Destinations](evidence/universal-builder/universal-links.json) |
| Gutenberg | WordPress 7.1.5 activated and imported the theme. Gutenberg validated 165 homepage blocks and both shared template parts, each containing a native image block. A heading was edited, saved, reloaded, verified on the frontend and restored. [Installation](evidence/universal-builder/wordpress-install.json) · [Block checks](evidence/universal-builder/universal-outputs.json) |
| Project safety | All 13 pre-existing projects retained their head and publication pointers. All 46 existing revision-document hashes matched. Previously packaged visual-editor evidence and exports matched their checksums. One disposable project was added. [Preservation](evidence/universal-builder/universal-preservation.json) |
| Builds | Go build, vet, uncached tests, TypeScript and the Vite production build exited 0. Vite reported its existing runtime URL warning and a main JavaScript chunk above 500 kB. [Build logs](evidence/universal-builder/builds.json) |

The screenshots cover the editor, the three output formats and the authoring controls. Each image opens at its original resolution. The packages contain the published fixture's artwork and content. [Visual evidence](evidence/universal-builder/index.html) · [HTML ZIP](evidence/universal-builder/officina-nord-html.zip) · [WordPress ZIP](evidence/universal-builder/officina-nord-wordpress.zip) · [Checksums](evidence/universal-builder/SHA256SUMS)

### Compatibility limits

- Full acceptance covers the current generated Automotive edition and WordPress 7.1.5 in Chrome. Arbitrary imported HTML can remain Custom HTML in Gutenberg. Historical reference recipes retain their restricted controls and adapters. This run did not certify other browsers, every layout combination, or every historical site in Gutenberg.
- The estimate form and consent control use their existing functional WordPress adapters. The location section uses its registered block. Installing the theme on an existing WordPress site preserves a previously configured Site Icon and owner-edited template parts.
- Global sections occupy the shared areas above or below page content. Local page sections reorder within the page. The logo artwork and business copy in the demo are illustrative.

### Implementation files

| Area | Files under the AlphaBeta root |
|---|---|
| Editor | `platform/ui/editor.html`, `platform/ui/editor.css`, `platform/ui/editor.js`, `platform/ui/sections.json` |
| Document, editing and projection | `platform/document.go`, `platform/editor.go`, `platform/projection.go`, `platform/export.go` |
| Native output | `platform/wordpress.go`, `platform/wp_native.go`, `platform/wp/native.php` |
| Website renderer | `automotive/src/App.tsx`, `automotive/src/lib/document.ts`, `automotive/src/lib/sectionLayouts.ts`, `automotive/src/components/Nav.tsx`, `automotive/src/components/Footer.tsx`, `automotive/src/components/FAQAccordion.tsx`, `automotive/src/components/GallerySection.tsx`, `automotive/src/components/ProcessSection.tsx`, `automotive/src/components/ServicesGrid.tsx` |
| Shared styling and interactions | `recipes/automotive-layout.css`, `recipes/automotive-controls.js` |
| Tests and delivery | `platform/foundation_test.go`, `scripts/commercial-smoke.mjs`, `BUILDER-STUDIO.md`, `evidence/universal-builder/` |

---

## Earlier visual editor delivery · November 25, 2026

**PARTIAL overall. The tested editing and publishing workflow passed.** A project owner can search the section library, preview a layout with their own content, edit the section, restore a revision and publish from the existing editor. The disposable Milwaukee project reached revision 12. Milano's editorial draft stayed at revision 3, unpublished. The original Milano project stayed at revision 4 with revision 2 live. The comparison covers those projects and representative exports. A usability study with business owners and exhaustive parity across XX and all output combinations remain open.

### Open on this Mac

From Terminal, the first command copies the active local owner's password without displaying it. Sign in as **owner**.

```sh
cd "/Users/panda/Alpha Digital site/AlphaBeta"
sed -n 's/^Password: //p' .local/unified-qa/access.txt | tr -d '\n' | pbcopy
open -a "Google Chrome" "http://app.alphabeta.localhost:8680/editor/3e8d972091828be875aed584d8017610588ab8efa0580312"
```

Open the Milano draft preview, the published disposable project, the independent exports and the screenshot comparison.

```sh
open -a "Google Chrome" "http://app.alphabeta.localhost:8680/preview/3e8d972091828be875aed584d8017610588ab8efa0580312/"
open -a "Google Chrome" "http://alphabeta.localhost:8680/s/19736d2cbd3c270cb897d8d993748c2b773050c4f62e9bf0/"
open -a "Google Chrome" "http://127.0.0.1:9742/" "http://127.0.0.1:9743/"
open -a "Google Chrome" "$PWD/evidence/visual-editor/index.html"
```

The WordPress administrator is **admin**. Use the disposable WordPress password for its own editor.

```sh
pbcopy < .local/unified-qa/builder-release-wp/login.txt
open -a "Google Chrome" "http://127.0.0.1:9743/wp-admin/post.php?post=4&action=edit"
```

The editor and owner preview require the running local AlphaBeta stack. The downloaded HTML and theme archives can be used independently. [HTML package](evidence/visual-editor/workshop-html.zip) · [WordPress package](evidence/visual-editor/workshop-wordpress.zip)

### What transferred from XX

| Read-only XX source | Existing AlphaBeta equivalent and change |
|---|---|
| `web/views/partials/left_sidebar.html` and `web/static/js/app.js` | The page selector and outline in `platform/ui/editor.js` now use the marketing library in `sections.json`. Shared parts are identified by scope. Optional sections can be inserted, duplicated, reordered, hidden and removed. |
| Layout catalog, section templates, and preview state in `web/static/js/app.js` | The existing Go draft operation validates each candidate. An isolated canvas renders the candidate with the project's recipe and media. Apply promotes the candidate into the current draft. Cancel dismisses it. Restore original selects the earliest recorded layout for that section. |
| `web/views/partials/right_inspector.html` and the media bindings in `app.js` | The contextual inspector groups content, appearance, layout and Media Studio. AlphaBeta reuses its own photo catalog, project uploads, video and service icons. |
| `web/views/partials/topbar.html` and `design_workspace.html` | The existing toolbar shows device, effective width, zoom, fit, preview, revision state, export and publish. Draft history supplies working undo and redo. App appearance is independent of the website's colors. |

The Go gateway serves the shell and preview atlas. The editor service validates edits and the projects service owns revisions. Generation still selects sections for the requested business journey. Semantic presets store their purpose separately from section renderer and layout. A customer concern, for example, retains its identity while using the FAQ renderer. Existing documents can omit the new property. The same document supplies the React canvas, standalone HTML and Gutenberg adapter. Customer-facing CSS is shared by the recipe and exported theme. XX supplied interaction patterns. AlphaBeta runs independently.

### Final section library

The full Automotive edition has **20 entries**. Header and Footer are shared project slots. The other 18 entries are optional. The picker filters by recipe edition, output adapter and content. The rail, bento and comparison layouts require multiple services. Media-led Hero choices require media. The picker contains 73 Chrome-rendered thumbnails. Selecting one opens a live preview with the project's own copy and imagery. [Thumbnail inventory](evidence/visual-editor/builder-thumbnails.json)

| Library entries | Available layouts in the full edition |
|---|---|
| Header | Recipe navigation, centered, grouped pills, capsule |
| Hero | Original, split, centered, immersive, spotlight, marketing |
| Partner logos | Row or grid with project-owned images and editable captions |
| Services and products | Original, two-column, three-column, alternating, image gallery grid, four-up, horizontal rail, dark grid, bento, comparison |
| About / Gallery | Original, two-column, editorial spread |
| Process | Original, stacked, timeline |
| FAQ, Customer concerns | Original, stacked |
| Workshop overview, Why choose us, Trust signals, Editorial copy, Offer comparison | Recipe composition, stacked, centered |
| Reviews, Contact, Quote request, Promotion, Final CTA | Recipe composition, stacked, centered |
| Map | Recipe default or explicit standard, split, wide, dark |
| Footer | Recipe, columns, editorial |

The Quote request section links to the site's estimate flow. The dedicated estimate form and consent control use theme-owned WordPress functional adapters. Partner logos export as native images and groups. Services use linked child pages and a native Query Loop. Location uses the registered location block where the recipe supports it. Historical reference pages can use the bundled recipe fallback. Imported markup can remain Custom HTML. Choosing WordPress surfaces adapter notes in the inspector.

### Acceptance evidence

| Check | Observed result |
|---|---|
| Go and frontend | Go production build, vet, uncached Go test suite, TypeScript typecheck and Vite production build all exited 0. Vite reported a 796 kB main JS chunk and a URL resolved at runtime. [Command output](evidence/visual-editor/build-checks.json) |
| Draft editing in Chrome 158 | Searched and previewed the library, inserted concerns and partner logos, previewed and canceled a Hero change, applied split, restored the original and undid it. Replaced the photo, loaded a project MP4 in the preview, changed typography, accent and spacing, saved, reloaded, restored content to a new revision and published. [Editor workflow](evidence/visual-editor/builder-accept.json) |
| Navigator and toolbar | Changed page, duplicated and moved a section, hid and showed it, removed it and undid the removal. Changed both shared layouts, toggled the charcoal shell, checked that the website accent stayed fixed, exited full preview with Escape, and fetched all three export downloads successfully. Disposable revision 12 remained intact after discarding these trials. [Controls](evidence/visual-editor/builder-tools.json) |
| Responsive and keyboard | Editor viewport and effective website canvas matched at 1440, 768 and 390 px. No document-level horizontal overflow in those checks. Escape dismissed the catalog and restored focus to its opener. [Viewport and focus](evidence/visual-editor/builder-accept.json) |
| Portable outputs | All three formats rendered the changed Hero title and secondary action, partner image, service rail, 600-weight section heading and 24 px mobile section spacing. Six distinct service destinations returned HTTP 200 in each format. The titles matched across formats with Italian selected. The independent HTML test blocked requests to AlphaBeta hosts. [Output checks](evidence/visual-editor/builder-outputs.json) |
| WordPress 7.1.5 | The installed theme produced 110 valid Gutenberg blocks on the tested homepage, including a native image for the test logo. An H1 edit was saved, reloaded in Gutenberg, checked on the frontend and restored. The fixture also checked subscriber denial. [Installation](evidence/visual-editor/wordpress-install.json) · [Editor results](evidence/visual-editor/builder-outputs.json) |
| Milano preservation | Both Milano revision and publication pointers matched their expected values. The original publication's two fresh hosted records matched every baseline field, including titles, font sizes, page heights, image URLs, captions, gallery count and six service links. The editorial draft preview still renders “La tua officina a Lambrate”. [Baseline](evidence/visual-editor/milano-baseline.json) · [Fresh capture](evidence/visual-editor/p0-preserved.json) · [Owner preview](evidence/visual-editor/builder-delivery.json) |

The screenshot viewer contains the Milano editor before and after at all three widths, library and layout previews, and a comparison with the archived XX services inspector. AlphaBeta captures are fresh. The assignment attachment contained the brief alone, so the five referenced screenshots could not be individually matched. [Open visual comparison](evidence/visual-editor/index.html)

### Coverage and limits

- This run exercised one complete automotive publishing workflow and a representative combination of exported layouts and styles. It does not establish full XX feature parity, product superiority or ease of use for first-time owners.
- Responsive controls cover device previews, adaptive layouts and per-section mobile spacing. Independent per-device designs, freeform pixel crops and page-specific header/footer overrides remain outside the implemented controls. Image treatment uses fit and five focal positions. Media belongs to the project. There is no cross-project media vault.
- The service and product catalog supports internal detail and inquiry destinations. Checkout, arbitrary action URLs and external media uploads remain outside this workflow. The disposable partner-logo test used a licensed workshop image captioned “Immagine di prova”. It represents test media only. [Photo credits](evidence/commercial-release/licenses/workshop-photography.txt)
- WordPress claims apply to the tested recipe and listed adapters. The complete matrix of layout, content, style, device and WordPress version combinations has not been exercised in Chrome. Existing fallback and import limits remain relevant. [Portability details](PORTABILITY.md)

### Changed files

| Area | Exact files under the AlphaBeta project |
|---|---|
| Editor and registry | `platform/ui/editor.html`, `platform/ui/editor.css`, `platform/ui/editor.js`, `platform/ui/sections.json`, `platform/ui/builder-previews.webp` |
| Backend, adapter and tests | `platform/gateway.go`, `platform/document.go`, `platform/editor.go`, `platform/projection.go`, `platform/wp_native.go`, `platform/foundation_test.go` |
| Automotive renderer and shared styles | `automotive/src/lib/document.ts`, `automotive/src/components/Hero.tsx`, `automotive/src/pages/Home.tsx`, `recipes/automotive-layout.css` |
| Browser verification and delivery | `scripts/commercial-smoke.mjs`, `BUILDER-STUDIO.md` and the files listed in the [evidence manifest](evidence/visual-editor/SHA256SUMS) |

The source inventory is explicit because this working directory has no Git metadata. The evidence manifest lists packaged results and their SHA-256 checksums. Development builds, fixture state and credentials stay in the local state directory.

---

## Earlier builder-studio delivery


**PARTIAL for commercial release.** Officina Levante is published locally at revision 5. The project was generated from a short business prompt, edited on the canvas, restored from history, published and exported to independent HTML and native WordPress. The original wordmark artwork and documentary commercial redistribution rights for the recipe photography are outstanding.

## Open the work on this Mac

Paste this into Terminal. The first page is public. The application uses the account **owner** and the password copied to the clipboard.

```sh
cd '/Users/panda/Alpha Digital site/AlphaBeta'
project=989b0761adbb0abc5eaec0fef524402e4c888bbf2a62312d
open -a 'Google Chrome' "http://alphabeta.localhost:8680/s/$project/"
sed -n 's/^Password: //p' .local/unified-qa/access.txt | tr -d '\n' | pbcopy
open -a 'Google Chrome' 'http://app.alphabeta.localhost:8680/#workspace'
```

After signing in, open the generator, editor and exported sites.

```sh
open -a 'Google Chrome' 'http://app.alphabeta.localhost:8680/#generate'
open -a 'Google Chrome' "http://app.alphabeta.localhost:8680/editor/$project"
open -a 'Google Chrome' 'http://127.0.0.1:9702/' 'http://127.0.0.1:9705/'
open evidence/builder-studio
```

Select **Riproduci video** in the Hero or focus it and press Enter. The workshop photograph is the poster for the silent brake-disc illustration. To edit the independent WordPress demo, copy its local password with `pbcopy < .local/unified-qa/studio-release/login.txt` and open `http://127.0.0.1:9705/wp-admin/post.php?post=4&action=edit` as **admin**.

If the app has stopped, run `ALPHABETA_STATE="$PWD/.local/unified-qa" python3 scripts/dev.py up` from the project root in a dedicated Terminal. The standalone HTML demo can be restarted independently with `/usr/sbin/httpd -D FOREGROUND -f "$PWD/.local/unified-qa/studio-final-httpd.conf"`. WordPress runs in disposable Playground. The delivered ZIPs remain available on disk. The backup verification created a second unpublished Officina Levante. The ID above opens the published project.

## The project and the editor

The input was “Officina Levante in Genova offering brakes and diagnostics. Goal: estimate. Coordinates: 44.4071,8.9339.” It produced an Italian site with brakes and diagnostics detail pages. The homepage leads from the Hero to service discovery, quote preparation, gallery, estimate comparison, process, FAQ, location, street map and a closing quote invitation. The reviews page identifies the lack of verified reviews. Hours require owner confirmation.

AlphaBeta uses charcoal navigation, red actions, a provisional multicolor text wordmark and a persistent Day/Night preference. The website uses its own green palette, bundled type, imagery and document-level settings. The existing gateway, identity controls and Go project, generation, editor and renderer services serve the application. A section's optional design settings now travel with the shared website document through draft, validation, revision, public projection, React rendering and Gutenberg export. XX supplied structural and interaction references. The Automotive components, imagery and page behaviors came from the existing Pandino-derived recipe.

At desktop width, the outline, canvas and inspector stay visible together. At 390 px the owner can switch among Outline, Canvas and Settings. The inspector offers content, compatible layouts, style, media, business details and section actions as applicable. Clicking a canvas element selects it. Double-clicking supported copy opens inline editing. The full preview follows internal page links and Escape returns to editing. [Responsive screenshots](evidence/builder-studio/responsive.jpg) · [Inspector and playback](evidence/builder-studio/video-and-inspector.jpg)

## Section and layout inventory

| Website element | Owner choices and behavior |
|---|---|
| Hero | Recipe, split, centered, full-viewport and centered overlay layouts. Single image, manual slideshow or bundled video. Replace the cover/poster, set crop, focal point, shading, height, headline scale, text placement, CTA destination, shape and position. |
| Service discovery | Original, two-column, three-column and alternating treatments. Editable service content and linked details, photography or icons, card radius, border and shadow. WordPress services are child pages displayed with a native Query Loop. Owners manage card images through its Featured Image block. |
| Benefits, trust, comparison | Searchable presets insert editable text sections. Owners can change the title, body, arrangement, alignment, background, spacing and reading width. The presets contain prompts for evaluating a quote and make no claim of customer endorsements. |
| Process and FAQ | Editable steps and questions, additions and removals. Recipe and stacked layouts retain the entries. WordPress uses Groups and native Details blocks. |
| Gallery | Editable images and captions, recipe and two-column arrangements. Owners can choose site images or replace them with bounded JPEG/PNG uploads. |
| Reviews, workshop overview, area | Edit supported content and business details, choose background, spacing and compatible composition. The project keeps unconfirmed hours and reviews explicit. |
| Location and map | Edit location, coordinates, zoom, radius and provider. Online street tiles and labeled offline regional fallback share the location. WordPress uses a registered location block. |
| Booking and closing CTA | Edit the section copy, supported action destination, arrangement and button shape. The quote form retains its existing adapter and local worksheet. WordPress uses a shortcode for the form. |
| Navigation and footer | Shared across pages, with business fields, section surfaces and compatible arrangements. WordPress exports template parts. |
| Legacy and imported material | Reference-only sections use existing renderers. HTML import supports bounded static packages and recognized simple text sections. A private signed backup preserves the full editable source of a generated project. |

The registry lists 11 insertable section types, three editorial presets and 17 section design properties. Label styles are plain text, filled pill, outlined pill and hidden. Site design also controls the palette and the heading and body fonts. Availability depends on section type, document edition and adapter. [Registry with fields, choices and destinations](platform/ui/sections.json)

## Fresh verification

| Area | Result |
|---|---|
| Builds and regression | PASS. Go build, 18 Go tests, TypeScript typecheck and Vite production build. The suite covers tenant ownership, authentication, origins, import validation, style validation, rollback, revision conflicts and generator outage. Vite warned about the main bundle size, approximately 782 kB before gzip. |
| Owner workflow | PASS. Chrome generated R1, switched layouts and undid the change, saved the full-viewport video and section styles in R2, restored the original in R3 and restored R2 into R4. A real inline heading edit produced published R5. A stale publish returned 409. Signed backup restore reproduced the pages in a separate unpublished project. |
| App appearance and section editing | PASS. Day/Night persisted through dashboard, generator, overview, editor, settings and files. The public document retained its own theme. Draft-only tests exercised shared header/footer colors, library search, insert, reorder, duplicate, hide, show, remove, undo and preview navigation. |
| Public pages and viewport | PASS. Chrome 158 checked the homepage and 13 additional hosted/static routes, plus the homepage and nine additional public WordPress routes at 1440, 768 and 390 px. Each crawled route returned 200, one H1, a canonical URL and no horizontal overflow. A missing URL returned 404 in all three. Three WordPress legal pages are drafts. Static HTML includes an extra first-service alias. |
| Video, styles and map | PASS. Enter started the 960 × 540 clip, pause worked, and the 1376 px poster decoded. The Hero filled the 900 px viewport height at every tested width. No autoplay, preload set to none. All three outputs rendered the selected 48 px CTA radius, 20 px service-card radius, 3 px border and chosen section surface. Chrome decoded Genova street tiles at zoom 16 and observed the regional outage message when tiles were blocked. |
| HTML | PASS. Apache served the export while Chrome blocked AlphaBeta origins. Every file served by Apache matched the corresponding file in the delivery ZIP. The package includes HTML, CSS, scripts, photographs, video, fonts, map assets and license notices. |
| WordPress | PASS. WordPress 7.1.5 on PHP 8.3 activated the theme, imported 12 media attachments and loaded 13 pages in Gutenberg without invalid or missing blocks. The owner edited an About heading, saved, reloaded and confirmed the frontend change. The owner also switched the Hero button to square in the Group inspector, saved, reloaded and verified the square shape on the frontend. Both settings were restored. Subscriber import was denied. |
| Existing customers | PASS for the two sealed published fixtures. Their public documents matched the recorded baselines. Another tenant received 404 for the document, revision and both exports. The anonymous project API returned 401. |
| Original wordmark fidelity | UNVERIFIED. The accessible attachment contained text. The implemented lowercase wordmark follows the requested multicolor direction. Approval against the original artwork requires the asset. |

[Browser route and viewport results](evidence/builder-studio/studio-outputs.json) · [Gutenberg block results](evidence/builder-studio/studio-native.json) · [Owner workflow](evidence/builder-studio/studio-owner.json) · [Inspector checks](evidence/builder-studio/studio-inspector.json) · [Go test names](evidence/builder-studio/go-tests.json)

## Visual review and release limits

The comparison uses Garage Olmo as the pre-change baseline, the saved Figma-derived Automotive capture as the design reference and published Officina Levante as the new output. The new Hero keeps its photo, heading and quote action together on mobile. The brake and diagnostic pages use their own images and quote destinations. Side-by-side review exposed mobile generator scroll position and the WordPress CTA corner difference. Both were corrected and rechecked. The user preference bar, WordPress button markup and editor canvas scaling account for visible differences among captures. [Website before and after](evidence/builder-studio/website-comparison.jpg) · [Earlier Figma-derived reference](evidence/premium-design/figma-reference.jpg) · [Supporting pages across formats](evidence/builder-studio/customer-pages.jpg)

[Dashboard before and after](evidence/builder-studio/dashboard-comparison.jpg) · [Generator before and after](evidence/builder-studio/generate-comparison.jpg) · [Editor before and after](evidence/builder-studio/editor-comparison.jpg) · [Day and Night themes](evidence/builder-studio/themes.jpg) · [Sign-in](evidence/builder-studio/studio-signin.png)

Commercial release still requires approval of the wordmark, confirmation of photography rights, live lead delivery and business review of supplied facts and legal pages. Independent HTML forms currently save a local worksheet. The map's street layer requires an online provider. AlphaBeta supports one bundled video with an owner-replaceable poster. Arbitrary video upload, unconstrained page import and freeform custom CSS are outside the supported editor surface. Chrome responsive emulation supplied the viewport evidence. Physical-device testing, screen-reader testing, research with business owners and production network performance remain unverified.

[Independent HTML ZIP](evidence/builder-studio/officina-levante-html.zip) · [Native WordPress theme ZIP](evidence/builder-studio/officina-levante-wordpress.zip) · [Archive checksums](evidence/builder-studio/SHA256SUMS) · [Exact delivery file list](evidence/builder-studio/changed-files.txt)
