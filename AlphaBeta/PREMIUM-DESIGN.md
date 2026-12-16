# Garage Olmo delivery

**PARTIAL for commercial release.** Garage Olmo was generated, edited, restored and published locally. Its website, independent HTML export and native WordPress installation passed the browser checks below. The latest attachment contained the brief but no five image files. The fresh Garage Vela baseline and the preserved Pandino Figma-derived reference supplied the visual comparison. Commercial redistribution rights for the recipe photography still require documentary confirmation.

## Open the delivery on this Mac

```sh
cd '/Users/panda/Alpha Digital site/AlphaBeta'
open -a 'Google Chrome' 'http://alphabeta.localhost:8680/s/dea664349a025fc957ffaf952aa17ce686860b90ba79d6a2/'
sed -n 's/^Password: //p' .local/unified-qa/access.txt | tr -d '\n' | pbcopy
open -a 'Google Chrome' 'http://app.alphabeta.localhost:8680/login'
```

Sign in as **owner** with the copied password, then run the following commands.

```sh
open -a 'Google Chrome' 'http://app.alphabeta.localhost:8680/editor/dea664349a025fc957ffaf952aa17ce686860b90ba79d6a2'
open -a 'Google Chrome' 'http://127.0.0.1:9688/' 'http://127.0.0.1:9697/'
open evidence/premium-design/website-before-after.jpg evidence/premium-design/editor-before-after.jpg
open evidence/premium-design
```

The disposable WordPress uses the account **admin**. To edit the native homepage, run these commands from the same directory.

```sh
pbcopy < .local/unified-qa/premium-delivery/login.txt
open -a 'Google Chrome' 'http://127.0.0.1:9697/wp-admin/post.php?post=4&action=edit'
```

If the app roles have stopped, start them with `ALPHABETA_STATE="$PWD/.local/unified-qa" python3 scripts/dev.py up` in a dedicated Terminal. The HTML host can restart independently with `/usr/sbin/httpd -D FOREGROUND -f "$PWD/.local/unified-qa/delivery-httpd.conf"`. WordPress Playground is disposable. The downloadable theme and HTML ZIP remain usable independently of the demo processes.

## What the short brief produced

“Garage Olmo in Torino offering brakes and diagnostics. Goal: estimate. Coordinates: 45.0703,7.6869.”

| Destination | Published composition |
|---|---|
| Home | Three-photo manual Hero with quote CTA → service discovery → benefit of preparing a worksheet → illustrative gallery → estimate comparison guide → three preparation steps → three FAQ answers → coverage and clearly marked sample hours → street map and directions → closing quote CTA |
| Services | Photographic introduction, brakes and diagnostics cards, quote CTA |
| Brakes and Diagnostics | Two separate detail URLs, each with its service-specific photo, description, preselected quote link and return to the directory |
| About | Workshop introduction, guide to the two services, what to bring and quote CTA |
| Gallery | Photographic introduction, 12 illustrative images, quote CTA |
| FAQ | Introduction, three editable questions and answers, quote CTA |
| Contact and estimate | Introduction, visible delivery status and local worksheet |
| Reviews | Introduction, disclosure that verified reviews are unavailable, suggested questions and quote CTA |
| Accessibility | Keyboard and map guidance, quote CTA |
| Privacy, Cookie and Legal | Three individually introduced owner-review drafts with supporting copy and next action. Hosted and HTML mark these noindex. WordPress imports them as drafts |
| System | Custom 404 with return-home link. Shared header, footer and preference controls |

The header gives priority to services, the workshop, gallery, FAQ and quote. The footer prioritizes contact, reviews, accessibility and legal information available on that output. The example uses the supplied city, services and coordinates. It supplies no verified street address, opening times, rating, testimonial, certification or price. The map pin represents the prompt coordinates in Torino. Physical business occupancy was never asserted. The site can present owner-supplied business evidence when it exists. [Section IDs and page inventory](evidence/premium-design/premium-generation.json)

## Implementation

The existing Go generator writes the edition, content, media references and controls into the shared website document. The React renderer, static package and Go Gutenberg exporter consume it. Shared Automotive CSS provides the split composition, reading widths, responsive typography, component treatments and focus states. Existing saved projects keep their edition. The same-origin gateway and independent project, generation, rendering and editor services continue to serve the application.

The three-column editor has grouped appearance properties, photo thumbnails with replacement and upload, visual layout controls, inline copy editing and saved/unsaved status. WordPress uses native Groups, headings, paragraphs, images, buttons, Video, Details and the service Query Loop. A registered location block handles Leaflet. The estimate and preference interactions retain their existing adapters. With no delivery integration configured, the form saves a session-local worksheet. The WordPress worksheet requests fewer fields than the hosted form. [Changed source files](evidence/premium-design/changed-files.txt)

The design review used alignment, reading measure and multi-width comparisons from the MIT-licensed Taste Skill after inspection of its instructions, installer and DOM checker at commit `d1a2bb41d927083ac7118f60cfc9cdf711810ea0`. No upstream script was installed or executed. The existing goal-specific section registry guided the page order. The original Gartner, Baymard and Contentsquare research documents were unavailable for direct attribution. [Reviewed upstream revision](https://github.com/Leonxlnx/taste-skill/tree/d1a2bb41d927083ac7118f60cfc9cdf711810ea0)

## Fresh verification

| Check | Observed result |
|---|---|
| Build and service tests | Go build, all 17 Go tests, TypeScript typecheck and Vite production build passed. Tests cover ownership, origin, stale edits, publication, import/export, rollback and generator outage. Vite reported a large main JS chunk, 778 kB before gzip |
| Owner workflow | Chrome generated revision 1. Single image, slideshow, native-control video, four label styles, photo replacement, sample hours, split layout and undo worked in the editor. Revision 2 saved the video and changed hours. Reload retained them. Restoring revision 1 produced revision 3, which was published. A stale publish returned 409 |
| Desktop, tablet, mobile | Chrome 158 checked 1440, 768 and 390 px. Each crawled page had one H1, a canonical URL, description and decodable images. No horizontal overflow. Independent HTML ran with AlphaBeta hosts blocked. All three outputs returned HTTP 404 for a missing route |
| Visual comparison | The archived Figma-derived Hero was 712 px high on desktop. The new desktop Hero is 605 px across all three outputs, with a 77.76 px heading, 20 px body copy and a visible action. At 390 px, copy stacks above the image, with a 45.6 px heading and 17 px body copy. At 768 px the split remains. The service directory uses the available width for its two offers |
| Gutenberg | WordPress 7.1.5 and PHP 8.3 activated the theme, imported 12 media attachments and created 13 native pages. Chrome checked every imported page for invalid or missing blocks. An owner changed the About heading, saved, reloaded and saw it on the frontend. The test restored the original heading. Subscriber import was rejected |
| Navigation and actions | Keyboard Enter advanced the manual carousel on all three outputs. Both service routes were reachable. The brakes CTA carried its selection into each quote form and the session-local worksheet saved. Delivery to a business was not configured |
| Map | Each output decoded 12 OpenStreetMap raster tiles at zoom 16 and rendered labeled Torino streets, its marker, controls, attribution and directions. With tile requests blocked, all three displayed the regional Natural Earth layer, outage text and directions. Earlier Garage Vela used the regional atlas at zoom 6 |
| Video | A separate QA revision played the bundled silent 960 × 540 brake-disc illustration on all three outputs with controls, no autoplay, and a 1376 × 768 poster. Blocking the MP4 still displayed the poster in standalone HTML and WordPress. The separate QA publication was restored afterward |
| Regression | Two older published documents matched their saved baselines. A different signed-in tenant received 404 for another project's document, revision and both export endpoints. Anonymous access to the project API returned 401 |
| Performance | One cold desktop loopback sample per adapter. Hosted, HTML and WordPress LCP measured 88, 84 and 456 ms. CLS measured 0.0070, 0.0048 and 0.0008. First-party transfer measured 5.71, 3.39 and 3.06 MB. Production mobile network performance remains unverified |

[Browser route and viewport measurements](evidence/premium-design/premium-outputs.json) · [Native block inventory](evidence/premium-design/premium-native.json) · [Timing sample](evidence/premium-design/premium-timings.json) · [Preservation and tenant checks](evidence/premium-design/quality-preservation.json)

## Media, map sources and release limits

Each final ZIP includes 12 local JPEGs, Outfit and Roboto, map assets and dependency notices. The video edition includes its MP4. The slideshow edition omits the unused clip. The final packaging build added the Vite dependency license manifest. Every existing file in each archive matched the corresponding browser-tested export byte for byte. The previously verified generated clip and authorized recipe images were reused. The workspace contained no independent commercial redistribution grant for the recipe photography. XX media was excluded for the same reason.

Pulse supplied the reusable Leaflet approach. Leaflet 1.9.4 is BSD-2-Clause. The offline fallback uses Natural Earth boundaries via world-atlas with its included notice. FindMe uses a separate Mapbox configuration. The live street layer uses OpenStreetMap tiles with visible attribution and an origin referrer. The public tile provider requires network access and has usage limits and no service-level guarantee. Exports retain attribution and external directions. [Tile policy](https://operations.osmfoundation.org/policies/tiles/) · [OSM attribution](https://www.openstreetmap.org/copyright)

The five requested screenshot files were unavailable. The comparisons below pair fresh baseline and delivery captures with the previously recorded Figma-derived reference. This run covers desktop Chrome with responsive viewport emulation and a local WordPress installation. Screen-reader, physical-device and other browser testing remain open. Production lead delivery, final legal copy, project-specific photo rights and production performance require separate verification.

[Website comparison](evidence/premium-design/website-before-after.jpg) · [Editor comparison](evidence/premium-design/editor-before-after.jpg) · [Responsive comparison](evidence/premium-design/responsive.jpg) · [Figma reference](evidence/premium-design/figma-reference.jpg) · [Road maps across outputs](evidence/premium-design/maps.jpg) · [HTML ZIP](evidence/premium-design/garage-olmo-html.zip) · [WordPress ZIP](evidence/premium-design/garage-olmo-wordpress.zip)
