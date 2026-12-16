# AlphaBeta commercial release candidate

## HTML-only v1 candidate · November 27, 2026

Sign in as `owner`. These commands copy the private QA password and open the saved pilot in Chrome.

```sh
cd '/Users/panda/Alpha Digital site/AlphaBeta'
sed -n 's/^Password: //p' .local/phase-one/unified-qa/access.txt | tr -d '\n' | pbcopy
project=$(cat .local/phase-one/unified-qa/phase-project)
open -a 'Google Chrome' "http://app.alphabeta.localhost:9970/editor/$project"
open evidence/panorama/phase-one-review
```

**Export.** Use the editor’s Export menu or the dashboard’s Project files. Standalone HTML downloads a saved revision as a ZIP with relative links. Project backup remains a separate owner-bound document. The WordPress conversion note contains three external links. The app makes no converter requests.

**Implementation.** The Go renderer produces markup for current Builder projects. For historical projects it invokes the bundled private Node entry to render the original Automotive components into ordinary HTML. Node runs on the renderer host. The customer opens the exported `index.html` directly. Package Node 22 or later and the full Vite output when deploying the renderer. The renderer serves public assets from the assets directory. Historical rendering admits one job per process and uses a two-second subprocess deadline.

**Historical inventory.** The Golf and Panda cards use the original recipe photos. The original Peugeot URL returned HTTP 404. Its approved replacement shows a Peugeot 3008 II BlueHDi 130. Each inventory ZIP includes the photographer, source and CC BY 2.0 license in `licenses/inventory-photos.txt`. The card links to the contact page for inquiries. [Photograph and attribution](https://commons.wikimedia.org/wiki/File:Peugeot_3008_II_BlueHDi_130_(2021)_(52013942904).jpg)

**Palette decision.** The read-only XX engine derives nine gamut-mapped OKLCH shades numbered 100–900 and preserves the selected color at 500. AlphaBeta retains its existing ten sRGB accent tokens from 0 through 900, with the selected color at 500. Its hover treatment selects black or white using relative luminance. Keeping these values preserves the colors of existing projects. [AlphaBeta shade definitions](platform/ui/accent-scale.css)

**Verification scope.** The current report and screenshots use the `v1-` prefix in the evidence directory. The `commercial-phase-*` files record the earlier Builder-control checks. Services supports one through four columns, Promotions supports one or two actions per card, and Hero supports zero, one or two section-level CTAs. The original project database was read only for this review. All test project writes were made on the private QA stack. Live street-map tiles and external destinations need a connection. Offline maps use the packaged regional atlas. Forms with no delivery destination save a worksheet in the browser.

### Final Chrome evidence

Chrome 158 opened the downloaded files directly with network access disabled. The current Builder pilot has 16 HTML files, 15 homepage sections, 13 homepage images and three local font faces. At 1440, 768 and 390 px, all 15 section heights, vertical positions, heading widths, horizontal positions and font sizes matched the Canvas. The test also exercised mobile keyboard navigation and saved a worksheet. A separate fixture verified offline regional map paths and the workshop marker. A two-page HTML import retained its homepage landmark, local stylesheet, image and contact link. [Pilot results](evidence/panorama/phase-one-review/commercial-v1-html.json) · [Map and import results](evidence/panorama/phase-one-review/commercial-v1-html-fixtures.json)

| Tested ZIP | Saved revision | HTML files |
|---|---:|---:|
| [Current Builder pilot](evidence/panorama/phase-one-review/v1-builder-html.zip) | 5 | 16 |
| [Automotive reference](evidence/panorama/phase-one-review/v1-legacy-3c65f3f9.zip) | 1 | 27 |
| [Test 1 12:01 24 Nov](evidence/panorama/phase-one-review/v1-legacy-5ec96abb.zip) | 1 | 27 |
| [Garage Aurora](evidence/panorama/phase-one-review/v1-legacy-6d4ba3f9.zip) | 6 | 7 |
| [Rossi Autocarrozzeria Milano](evidence/panorama/phase-one-review/v1-legacy-e3e5b02e.zip) | 1 | 5 |

All 66 historical HTML files opened offline. Chrome compared the original headings, paragraphs, table cells and inventory specifications on 50 original routes, and the homepage Hero bounds on each project at three widths. The test followed service-area and English legal links, transferred a phone number and service selection from Contact to Estimate, saved a worksheet, expanded an FAQ and operated the mobile menu and slideshow where present. Original municipality pages used a random distance. Exported pages use a service-area description where the saved project has no measured distance. Rossi has an empty service catalog in its saved revision. [Historical results](evidence/panorama/phase-one-review/commercial-v1-html-legacy.json) · [Visual evidence](evidence/panorama/phase-one-review/v1-legacy-visual-review.jpg)

The five review ZIPs passed archive integrity and relative CSS asset checks. The Go suite verified the published-versus-draft selection, export ownership and HTML-only API. Go build, Go vet, TypeScript typecheck and the production Vite builds passed. Browser accessibility checks cover sampled contrast pairs, landmarks, image alternatives and keyboard controls. They do not constitute a WCAG certification.

To open the original Automotive reference from the tested ZIP:

```sh
cd '/Users/panda/Alpha Digital site/AlphaBeta'
review=$(mktemp -d)
unzip -q evidence/panorama/phase-one-review/v1-legacy-3c65f3f9.zip -d "$review"
open -a 'Google Chrome' "$review/index.html"
```

## Historical acceptance records

The records below describe earlier milestones and their test environments. The current v1 download format and commands are documented above.

### Earlier Builder Phase 1 review · November 27, 2026

The candidate runs on a private QA stack at port 9970. All browser edits and WordPress imports in this review use disposable drafts. The release on port 8680 was left running separately.

Open the project in Terminal on this Mac:

```sh
cd '/Users/panda/Alpha Digital site/AlphaBeta'
project=$(cat .local/phase-one/unified-qa/phase-project)
sed -n 's/^Password: //p' .local/phase-one/unified-qa/access.txt | tr -d '\n' | pbcopy
open -a 'Google Chrome' "http://app.alphabeta.localhost:9970/editor/$project"
open -a 'Google Chrome' 'http://127.0.0.1:10037/'
open evidence/panorama/phase-one-review
```

The Builder username is `owner`. The standalone WordPress QA editor runs on port 10036. Copy its disposable password with `pbcopy < .local/phase-one/unified-qa/review-standalone/login.txt` and sign in as `admin`.

Chrome 158 verified the draft preview, mounted canvas updates, keyboard section actions, media pickers, section outlines and six Hero layouts. The saved pilot has 15 main sections. Section heights and vertical positions, heading horizontal positions, widths and font sizes matched between Canvas, standalone HTML and standalone WordPress at 1440, 768 and 390 px. These are geometry measurements. Header glyph rendering and third-party forms require separate visual review.

The standalone Gutenberg page contained 258 valid blocks and zero shortcodes, including the theme's form adapter. Native heading edits survived save and reload. The framework-free HTML worked on an independent static server with 14 linked pages, 16 local resources, and 15 main sections visible with JavaScript disabled. Chrome measured 60 palette/contrast samples across both exports. MP4 and WebM have a 4 MiB per-file budget and each encoded revision has a 7 MiB budget.

Service columns retain the 1–4 range. Each promotion card keeps its own 1–2 buttons. Hero alone has a section-level limit of two. The release has no automatic migration of published designs.

Primary implementation files include `platform/ui/editor.{html,js,css}`, `platform/{document,editor,projection,export,publicpages,wp_native}.go`, `platform/wp/{import-content.php,editor-preview.php,native.css,native.php}`, `recipes/automotive-layout.css`, `automotive/src/App.tsx`, `automotive/vite.config.ts` and the existing Automotive components. The verification runs use `scripts/wordpress-qa.py`, `scripts/chrome-smoke.mjs` and `scripts/commercial-smoke.mjs`.

### Existing-theme verification

The five classic-theme editor tests ran on clean, site-owned child themes of the listed parents on WordPress 6.6. Their child bootstrap loaded the packaged `editor-preview.php`. Twenty Twenty-Four used its own Global Styles. The classic parent-only tests also exercised the public draft and host chrome. An ordinary parent theme needs a site-owned hook or an approved optional integration to load the editor stylesheet.

| WordPress theme | Local port | Comparison |
|---|---:|---|
| Astra 4.14.3 | 10051 | [Editor and frontend](evidence/panorama/phase-one-review/astra-editor-and-page.jpg) |
| GeneratePress 3.6.1 | 10052 | [Editor and frontend](evidence/panorama/phase-one-review/generatepress-editor-and-page.jpg) |
| Kadence 1.6.0.1 | 10053 | [Editor and frontend](evidence/panorama/phase-one-review/kadence-editor-and-page.jpg) |
| OceanWP 4.2.9 | 10054 | [Editor and frontend](evidence/panorama/phase-one-review/oceanwp-editor-and-page.jpg) |
| Twenty Twenty-Four | 10055 | [Editor and frontend](evidence/panorama/phase-one-review/twentytwentyfour-editor-and-page.jpg) |
| Neve 4.2.20 | 10056 | [Editor and frontend](evidence/panorama/phase-one-review/neve-editor-and-page.jpg) |

Each fixture imported 14 drafts and 13 media assets. Chrome found 268 valid blocks on the imported home page and zero shortcodes. It edited a heading, saved and reloaded it, submitted the local WPForms test form, and reopened Complianz preferences after declining cookies. The five Hero heading properties matched across editor and frontend. Four Hero and Services probes matched the static export for font family, size, weight, color, padding, margin and gap. Disabling 1,325 scoped CSS rules did not change the measured styles of the host header, footer or their links. These comparisons cover the tested fixtures and properties. The screenshots show differences in available content width and surrounding theme UI.

The [WordPress Tools import screen](evidence/panorama/phase-one-review/phase-wordpress-import-preview.png) showed the host header/footer message and defaulted the editor choice to Yes. Chrome confirmed No, opened the imported draft, then selected Yes and reopened the same draft. The GeneratePress editor heading changed from 42 px to the configured 56 px. The real WP-CLI acceptance fixture also exercised cancel, explicit No and default Yes. In GeneratePress, withholding the package stylesheet left all 268 blocks valid and a heading could still be edited, saved and reloaded. The editor used the host's 42 px heading while the frontend kept the kit's 56 px heading.

```sh
cd '/Users/panda/Alpha Digital site/AlphaBeta'
theme=generatepress
port=10052
pbcopy < ".local/phase-one/unified-qa/editor-$theme/login.txt"
open -a 'Google Chrome' "http://127.0.0.1:$port/wp-admin/post.php?post=27&action=edit"
open -a 'Google Chrome' "http://127.0.0.1:$port/?page_id=27&preview=true"
```

Sign in as `admin` on the selected disposable WordPress fixture. The screenshots in `evidence/panorama/phase-one-review` also include the top and footer of every host page.

## Earlier commercial pilot


**Local Automotive workflow passed. Commercial launch is PARTIAL.** A short prompt generated a separate Autojolly Milano project. An owner customized its imagery, video, services, navigation targets, colors and typography through the builder. The owner chose revision 2 for publication and retained revision 4 as the editable head. The two public ZIPs below represent revision 2.

## Open the pilot on this Mac

Paste this into Terminal. The first command opens the published website without a login. The dashboard, builder and owner preview use the local account **owner**. The password command copies the existing QA password to the clipboard.

```sh
cd '/Users/panda/Alpha Digital site/AlphaBeta'
project=$(cat .local/unified-qa/commercial-project)
open -a 'Google Chrome' "http://alphabeta.localhost:8680/s/$project/"
sed -n 's/^Password: //p' .local/unified-qa/access.txt | tr -d '\n' | pbcopy
open -a 'Google Chrome' 'http://app.alphabeta.localhost:8680/#workspace'
open -a 'Google Chrome' "http://app.alphabeta.localhost:8680/editor/$project"
open -a 'Google Chrome' "http://app.alphabeta.localhost:8680/preview/$project/"
open -a 'Google Chrome' 'http://127.0.0.1:9720/' 'http://127.0.0.1:9721/'
open evidence/commercial-release
```

Local WordPress 7.1.5 runs on port 9721. The separate minimum-version QA installation runs on 9723. Use **admin** for the dedicated 7.1.5 Site Editor. Its password can be copied with `pbcopy < .local/unified-qa/commercial-release/login.txt`. The old pilot remains on its previous project ID and WordPress port 9714.

If a local service has stopped, run its command from the project root in a separate Terminal and leave it open.

```sh
ALPHABETA_STATE=.local/unified-qa python3 scripts/dev.py up
```

```sh
/usr/sbin/httpd -D FOREGROUND -f "$PWD/.local/unified-qa/commercial-httpd.conf"
```

```sh
ALPHABETA_STATE=.local/unified-qa WP_QA_DIR=commercial-release WP_QA_PORT=9721 python3 scripts/wordpress-qa.py
```

## Delivery

- [Standalone HTML ZIP](evidence/commercial-release/autojolly-milano-html.zip) · [Native WordPress theme ZIP](evidence/commercial-release/autojolly-milano-wordpress.zip)
- [Before and after at three widths](evidence/commercial-release/comparison-hero.jpg) · [Services in all three formats](evidence/commercial-release/comparison-services.jpg) · [Dashboard and editor](evidence/commercial-release/comparison-builder.jpg)
- [Section, layout, control and token inventory](evidence/commercial-release/inventory.md) · [Changed source and delivery files](evidence/commercial-release/changed-files.txt) · [Checksums](evidence/commercial-release/SHA256SUMS)
- [Media sources and license terms](evidence/commercial-release/licenses/workshop-photography.txt) · [Bundled dependency notices](evidence/commercial-release/licenses/bundled-dependencies.md)

## Architecture and compatibility

The gateway, project store, generator, editor and renderer continue to run as five Go processes. The application gateway serves dashboard, builder and authenticated preview on one origin. Published sites use the public origin. Both export adapters read the same selected public revision. SQLite retains ownership, the draft head, saved revisions and the selected publication. The signed backup remains an owner-only download.

New generation selects design edition 2. It adds fourteen semantic choices to the seven palette roles and two font families. The section registry declares adapter support for a featured service mosaic, a service comparison list, a process timeline and a photo spread. Stable sections retain their content, media and links as layouts change. Navigation, Hero, card, map, FAQ, scheduling worksheet and footer builds reuse the existing Automotive implementation. Shared application colors, focus and appearance controls remain in the application shell. The customer renderer has its own stylesheet and theme tokens.

The editor uses the existing three-panel shell. Layouts have thumbnails in the outline and a shortcut from the inspector. Full preview follows service-specific destinations. Service cards can open a detail page, the catalog or the quote worksheet. The footer invitation can be hidden. Shared controls apply where the registry and the selected layout support them. The WordPress theme uses editable Pages, Query Loop, block patterns and native shared parts. The map has a location block. The worksheet and preference banner retain functional adapters.

### WordPress recovery

The previous live QA homepage returned HTTP 200 with 20,205 bytes and no business headline. Its active theme tree contained none of the 61 expected files. The original launcher mounted its QA scratch area but kept WordPress itself under a host temporary directory. The exact process that removed the files is unknown. The repair retained the database and uploads and recovered the missing files from the previous theme ZIP. The launcher now mounts the full site in its own QA directory before installation. A subsequent start resumes the existing database. The recovery check returned 84,671 bytes with the prior pilot's headline and services.

The new pilot's installed theme matched all 52 package files. Restart verification compared their bytes and the digest of 21 page and template-part records. The check also required a rendered H1, service mosaic and visible media-credit link. [Restart evidence](evidence/commercial-release/commercial-durability.json)

## Acceptance

All rows below describe fresh local checks for this delivery unless explicitly labeled historical. Chrome was 158.0.8127.88. Each visual width is measured in CSS pixels.

| Workflow | Result | Evidence |
|---|---|---|
| Build, typecheck and regression | PASS | Go build and vet succeeded. All 20 Go tests passed, including ownership, generator outage, private backup, invalid edits and premium edition boundaries. TypeScript typecheck and production Vite build succeeded. [Go results](evidence/commercial-release/commercial-go.ndjson) · [Vite output](evidence/commercial-release/commercial-vite.log) |
| Sign-in, dashboard, generation and preview | PASS | Anonymous project requests returned 401. Chrome signed in, submitted the short Lombardia prompt, opened the new editor and loaded the owner preview. Day/Night persisted across navigation. [Owner](evidence/commercial-release/commercial-owner.json) · [Controls](evidence/commercial-release/commercial-controls.json) |
| Brand, services and media | PASS | JPEG poster and MP4 uploads survived save/reload. The published formats rendered Georgia 400, navy ink and a 28 px card gap. Six cards retained their links and the first card retained its wheel symbol and quote destination. [Measurements](evidence/commercial-release/commercial-outputs.json) |
| Layout and canvas interaction | PASS for exercised controls | Chrome switched Hero compositions, reached full-viewport video, changed header and footer settings, opened the comparison list, and scrolled the service carousel with Enter in full preview. Inline heading editing, insert, duplicate, hide, show, drag-and-drop and remove all updated the draft. Undo returned its original section order and count. Map variants, row heights and the optional footer invitation also responded. [Structure](evidence/commercial-release/commercial-structure.json) [Controls](evidence/commercial-release/commercial-controls.json) |
| Save, undo, restore and publication | PASS | Revision 2 contains the owner changes. Revision 3 was a temporary title edit. Restoring revision 2 created revision 4. Publishing the selected earlier revision kept the head at 4. [Owner](evidence/commercial-release/commercial-owner.json) |
| Multipage output and static independence | PASS | Chrome opened 17 HTML routes on each of hosted and standalone, and 14 published WordPress pages. Three WordPress legal drafts were checked in Gutenberg. Each output had a working sitemap and an HTTP 404 for an unknown path. The standalone test blocked the AlphaBeta hostname. [Routes](evidence/commercial-release/commercial-outputs.json) |
| Media, map and mobile navigation | PASS | The 768 × 432 video played from a keyboard action in all three formats. Six service images decoded per format. The 960 px poster decoded when the MP4 was deliberately made unavailable. Licensed photos have accessible credit links. Street tiles loaded inside the map bounds, and mobile menus opened and closed. [Media](evidence/commercial-release/commercial-media.json) · [Geometry](evidence/commercial-release/commercial-outputs.json) |
| Responsive geometry and sampled accessibility | PASS for measured cases | All three formats were measured at 390, 639, 641, 739, 741, 759, 761, 767, 768, 769, 1023, 1025 and 1440. No measured page overflowed. At 390 the service grid had one 352 px column. One H1, visible keyboard focus, reduced-motion treatment and a 48 px primary action were confirmed. Primary-button contrast measured 11.81:1 and the sampled service heading measured 14.53:1. [Browser evidence](evidence/commercial-release/commercial-outputs.json) |
| Gutenberg and theme updates | PASS | On 7.1.5 and 6.6, Chrome opened 17 pilot pages, verified block validity, edited the Hero button shape, saved and reloaded the About heading and verified it on the front end after admin theme replacement. The final ZIP was used on both installations. The 7.1.5 page editor switched the native services group to the comparison list and restored it. [7.1.5](evidence/commercial-release/commercial-native.json) · [6.6](evidence/commercial-release/commercial-66-native.json) |
| Shared parts and restart durability | PASS | The real Site Editor on both versions saved, reloaded and restored changes to the header and footer. After the final 7.1.5 restart, all 52 theme files and 21 owner records matched, and the homepage still contained the business H1 and service cards. [7.1.5 parts](evidence/commercial-release/commercial-release-parts.json) · [6.6 parts](evidence/commercial-release/commercial-wp66-parts.json) · [Restart](evidence/commercial-release/commercial-durability.json) |
| Tenant boundaries and preservation | PASS for fixtures | A second account received 404 on the project, revision and three exports. The older appointment and catalog public documents matched their baselines. The prior Milano Hero retained its text, box, typeface, size and color at all three widths. Tablet and mobile captures were pixel-identical. Desktop differed in 124 pixels in one 18 × 27 px area. [Controls](evidence/commercial-release/commercial-controls.json) · [Pixel comparison](evidence/commercial-release/historical-pixels.json) |
| Commercial release | PARTIAL | Owner publication approval, production operations, legal review and nontechnical owner acceptance remain open. |

## Business, rights and release limits

The local pilot uses the previously verified Autojolly Milano identity, address, telephone and opening hours. Its six service pages cover servicing, brakes, tyres, diagnostics, air conditioning and oil changes. The pilot has no review score or partner endorsement. Photography illustrates workshop activities and does not identify people as Autojolly staff. The earlier release report documents the verification sources. [Business sources](AUTOMOTIVE-LAUNCH.md)

The new photographs and adapted battery-inspection video have item-level source, author, license and modification notices. The brake-disc image retains its CC BY-SA 3.0 terms. The other photographs are CC BY 2.0 or public domain as listed. The actual Roboto 3.009 file points to the Open Font License. Its notice now matches upstream Roboto Classic. Outfit also uses OFL 1.1. Exported dependency notices cover React, React DOM, Scheduler, QRCode, DijkstraJS, Phosphor and Leaflet. Existing world-atlas attribution accompanies the offline map. The layouts use AlphaBeta, native Gutenberg and CSS. No external UI kit was added. [Roboto upstream](https://github.com/googlefonts/roboto-classic/blob/main/OFL.txt) · [Archive notices](evidence/commercial-release/licenses)

Before an external business launch, the owner must approve the copy, identity and legal drafts. The quote workflow prepares a local worksheet. Customer delivery, production identity, backups and monitoring still require deployment configuration. Re-export static files with the production canonical base. Street tiles need network access and an appropriate production provider arrangement. The application wordmark is provisional. Check rights for owner-supplied media. This acceptance tested illustrative workshop media and one business journey in detail.

The language selector localizes navigation and known labels. Owners supply translations for their own copy. The native theme preserves owner edits when replaced. Later AlphaBeta changes do not synchronize over those edits. The footer, headings, services and media are editable through native controls. Per-card icon and destination metadata are authored in AlphaBeta before export. The Chromium results cover two local WordPress versions, one browser engine and sampled contrast pairs. A full accessibility audit, owner usability session, managed-host test and theme/plugin compatibility matrix remain open. Historical fixture comparisons cover the recorded sites and views. The application still uses a shared renderer, so these results do not establish immutable rendering for every old revision.

## Milano editorial draft · November 25, 2026

The dashboard project **Autojolly Milano · proposta editoriale** has editable revision 3 and published revision 0. It was generated as a separate project using the same workshop facts. The original Milano project has editable revision 4 and published revision 2. Its measured homepage geometry, text, card destinations and image references matched both baseline widths after the final local deployment. [Published recheck](evidence/milano-p0/published-recheck.json)

Open the offline comparison on this Mac. Choose a format and viewport, then click either full-page capture for original resolution.

```sh
cd "/Users/panda/Alpha Digital site/AlphaBeta"
open -a "Google Chrome" "$PWD/evidence/milano-p0/index.html"
```

Open the live draft outputs while the local QA services are running. The first URL uses the AlphaBeta owner session.

```sh
open -a "Google Chrome" "http://app.alphabeta.localhost:8680/preview/3e8d972091828be875aed584d8017610588ab8efa0580312/"
open -a "Google Chrome" "http://127.0.0.1:9730/"
open -a "Google Chrome" "http://127.0.0.1:9731/"
```

| Fresh verification | Result |
|---|---|
| Hosted, standalone HTML and WordPress | Each has 1440 px and 390 px before/after captures. The draft headline measures 64.8 px and 40 px, down from 106.56 px and 52 px. Hero body copy measures 18 px at both widths. |
| Homepage media and navigation | One hero photograph, six service photographs and three captioned gallery photographs use ten distinct images. All six service destinations, the directory and the quote form opened in each format at both widths. FAQ expansion, mobile menu and directions link checks passed. |
| Standalone HTML | Chrome blocked AlphaBeta origins during the final HTML checks. The HTML package supplied the website assets. Street tiles still use an external map service. |
| WordPress 7.1.5 | The local theme activated, imported its pages and media, and rejected a subscriber import. Gutenberg loaded 85 valid homepage blocks, including a native service query, three gallery images and an AlphaBeta location block. |
| Build and tests | TypeScript, Vite production build, Go build and Go suite passed. The focused regression checks all three public document projections. |

The worksheet prepares information for the customer to share with the workshop. Conversion lift and delivery to the workshop were outside this visual verification. The hosted draft includes its workspace navigation bar. Native WordPress retains differences in its mobile menu, hours and footer. The local QA packages were rendered from the owner preview document using the existing export adapters. The customer download flow continues to require a published revision.

[Full-page comparison](evidence/milano-p0/index.html) · [Before measurements](evidence/milano-p0/before.json) · [After measurements and routes](evidence/milano-p0/after.json) · [Gutenberg and capture validation](evidence/milano-p0/review.json) · [HTML package](evidence/milano-p0/milano-draft-html.zip) · [WordPress theme](evidence/milano-p0/milano-draft-wordpress.zip)
