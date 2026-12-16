# AlphaBeta generated website quality

Verified November 24, 2026. Garage Vela is a new Automotive project. Its short brief supplied Torino, brakes, diagnostics, a quote goal and coordinates. Revision 1 used the original three-image Hero. The owner selected a video in the editor, saved, reloaded and published revision 2. The published site, standalone HTML package and native WordPress installation use that revision.

## Open on this Mac

Sign in as **owner**. The password copied below belongs to the running service on port 8680. The default installation has a different password in a different file.

```sh
cd '/Users/panda/Alpha Digital site/AlphaBeta'
sed -n 's/^Password: //p' .local/unified-qa/access.txt | tr -d '\n' | pbcopy
open -a 'Google Chrome' 'http://app.alphabeta.localhost:8680/login'
```

After signing in, open the editor. The other three URLs are public and can be opened without a login.

```sh
open -a 'Google Chrome' 'http://app.alphabeta.localhost:8680/editor/4bf708c38f61593d70e3357d39c983081f80602bddc388bf'
open -a 'Google Chrome' 'http://alphabeta.localhost:8680/s/4bf708c38f61593d70e3357d39c983081f80602bddc388bf/'
open -a 'Google Chrome' 'http://127.0.0.1:9686/' 'http://127.0.0.1:9695/'
open evidence/website-quality/map-comparison.jpg
open evidence/website-quality
```

The dashboard is at `http://app.alphabeta.localhost:8680/`. The original Ricambi Dora WordPress site with the repaired map is at `http://127.0.0.1:9690/`. To inspect Garage Vela in Gutenberg, open `http://127.0.0.1:9695/wp-admin/post.php?post=4&action=edit`. Use the disposable WordPress account `admin` and copy its password with `pbcopy < .local/unified-qa/quality-release/login.txt`.

If the five app roles have stopped, run `ALPHABETA_STATE="$PWD/.local/unified-qa" python3 scripts/dev.py up` from the project root and keep that Terminal open. The standalone HTML site runs independently under Apache with `ErrorDocument 404 /404.html`. Its existing QA configuration can be restarted with `/usr/sbin/httpd -DFOREGROUND -f "$PWD/.local/unified-qa/quality-httpd.conf"`. WordPress runs in a disposable Playground process. The ZIPs and screenshots can be inspected without the demo processes.

## Site inventory

| Page | Hosted and HTML path | WordPress |
|---|---|---|
| Home | `index.html` and the base directory | Native front Page with the Hero, service discovery, gallery, process, FAQ, service area, map and closing CTA |
| Service directory | `services.html` | Query Loop over the two child Pages |
| Brakes and diagnostics | `service-freni.html`, `service-diagnosi.html` | Two native child Pages with excerpts, photos and a quote handoff |
| Business introduction | `about.html` | Editable heading and body |
| Portfolio | `gallery.html` | Local illustrative images with editable alternatives |
| Reviews | `reviews.html` | Honest empty state for verified feedback |
| FAQ | `faq.html` | Native Details blocks |
| Contact and quote | `estimate.html` | Native Page with the existing request shortcode. This project has no delivery destination. |
| Privacy, cookies and terms | `privacy.html`, `cookies.html`, `terms.html` | Three unpublished draft Pages. Hosted and HTML show labeled draft copy with noindex. |
| Missing page | Custom HTTP 404 and a link home. HTML includes `404.html`. | Block theme 404 template |
| Discovery | `sitemap.xml`, `robots.txt` | Core `wp-sitemap.xml` and `robots.txt` |

The generic `service-detail.html` entry retains its first-offer fallback and canonical. Existing hash routes remain available. The generator selects portfolio and other supporting pages from the document’s composition. A product inquiry brief can omit a workshop gallery or empty reviews page. Published legal drafts still need owner review for their jurisdiction. WordPress owners control publication in the normal Pages workflow.

## Fresh acceptance

| Check | Result |
|---|---|
| Login | PASS. Direct GET returned the login form. The other local stack’s password returned HTML 401, a visible retry message and no session. The configured owner received a 303 redirect and an HttpOnly, SameSite=Strict session. Chrome reached the dashboard and editor. A foreign form origin returned 403. |
| Editor and publication | PASS. Chrome generated the project, saw three slides, selected video, saved, reloaded and published revision 2. Stale publication returned 409. Another tenant received 404 for project, revision and both export reads. |
| Navigation and rendering | PASS. Chrome followed same-origin links on all three outputs. Each visited content page had one H1, a title, description, Open Graph title and canonical. Rendered images decoded. Desktop, tablet and phone checks used 1440, 768 and 390 px. |
| Maps | PASS. The marker, city label, zoom controls, attribution and directions use the supplied location. Browser layout and hit tests verified horizontal containment. In the original Ricambi Dora demo, the cookie banner received pointer hits where it overlapped the map at all three widths. |
| Media | PASS. The original slideshow is the default. The selected video has a local poster and native controls. Playback was user-initiated and worked in hosted, independent HTML and WordPress. Under reduced motion it remained paused until play was requested. |
| HTML and SEO | PASS. The static server used the exported files with the AlphaBeta origin blocked in Chrome. The origin sitemap index excluded unpublished projects. All nine Garage Vela indexable URLs returned 200. Standalone canonicals and sitemap use the actual static origin. Drafts and previews carry noindex. Missing paths returned the custom page and HTTP 404. |
| WordPress | PASS on 7.1.5. The theme activated and installed ordinary Pages, template parts and 12 local photo attachments. Every tested Page parsed into valid blocks. Header and footer edits survived a Site Editor save and reload. Gutenberg changes to the Hero video, a gallery image alternative and a legal draft persisted. A saved homepage edit survived admin ZIP replacement. Test edits were restored. |
| Preservation and engineering | PASS. The two earlier Automotive publications matched the website documents embedded in their sealed HTML exports. The Go build, full Go tests, vet, TypeScript check and Vite production build passed. All five Go roles reported healthy. Vite retains its large JavaScript chunk warning. |

The tests verified local metadata, crawlable links and delivery behavior. They do not measure search rankings. WordPress manages its own permalinks and sitemap after activation. For static deployment, set **HTML public URL** in **Project files** before download, configure the host’s error document, and serve or merge robots.txt at the origin root.

## Map and media provenance

Pulse’s `site-next/src/pages/pulse/atlas.ts` uses Leaflet. FindMe Automotive uses Mapbox GL JS 3.9.4 and its own provider configuration. AlphaBeta keeps Leaflet 1.9.4 (BSD-2-Clause), the bundled Natural Earth regional atlas distributed via world-atlas (ISC notice), and the supported online OpenStreetMap tile option. The adapter clips Leaflet’s panes and controls within a local stacking context, uses the recipe accent for the pin, and labels the supplied city. The offline map supplies regional context. Street tiles and external directions need internet access. Both export formats include the notices. [Leaflet notice](automotive/public/licenses/Leaflet.txt) · [World Atlas notice](automotive/public/licenses/world-atlas.txt) · [OSM tile policy](https://operations.osmfoundation.org/policies/tiles/)

XX’s media directory contains real Automotive MP4s and photos. Its README describes uploading warranty clips. The inspected files and catalog did not establish per-asset redistribution rights. **XX media reuse is PARTIAL pending license evidence.** The release reuses 12 existing photos from the authorized Automotive recipe and adds one original illustrative brake-disc animation. The silent H.264 clip is 960 × 540, five seconds long and about 125 KiB. It downloads on demand. The WordPress owner edits a core Video block pointing to the theme asset. [XX media inspection](evidence/website-quality/xx-media.json) · [Delivered media and image dimensions](evidence/website-quality/delivered-media.json)

## Deliverables and limits

[Standalone HTML ZIP](evidence/website-quality/garage-vela-html.zip) · [WordPress theme ZIP](evidence/website-quality/garage-vela-wordpress.zip) · [Before/after map screenshots](evidence/website-quality/map-comparison.jpg) · [Changes by path](evidence/website-quality/changes.txt) · [Browser results](evidence/website-quality/quality-public.json)

Automotive remains the verified recipe. No real lead delivery was configured for Garage Vela. Legal sign-off, production identity and recovery, deployment-specific canonical URLs, and production map-provider capacity remain operator responsibilities. The fresh WordPress acceptance covers 7.1.5. The earlier 6.6 report predates this milestone’s routes and video block.
