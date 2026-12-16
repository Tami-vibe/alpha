# AlphaBeta Builder and Autojolly Milano

**Local acceptance passed for the builder, hosted site, standalone HTML and native WordPress. Public launch is partial.** Autojolly Milano revision 3 is published on this Mac. The workshop has not approved an external release. The estimate flow prepares a worksheet, the legal notices need review, and the photography and provisional AlphaBeta wordmark need commercial clearance.

## Open the release

Paste this into Mac Terminal. The first command after the project variable opens the public pilot directly. For the builder, use **owner** and paste the password copied to the clipboard.

```sh
cd '/Users/panda/Alpha Digital site/AlphaBeta'
project=$(cat .local/unified-qa/launch-project)
open -a 'Google Chrome' "http://alphabeta.localhost:8680/s/$project/"
sed -n 's/^Password: //p' .local/unified-qa/access.txt | tr -d '\n' | pbcopy
open -a 'Google Chrome' 'http://app.alphabeta.localhost:8680/#workspace'
```

After signing in, these open the editor, owner preview, standalone HTML and WordPress respectively.

```sh
open -a 'Google Chrome' "http://app.alphabeta.localhost:8680/editor/$project"
open -a 'Google Chrome' "http://app.alphabeta.localhost:8680/preview/$project/"
open -a 'Google Chrome' 'http://127.0.0.1:9712/' 'http://127.0.0.1:9714/'
open evidence/automotive-launch
```

For the disposable WordPress editor use **admin**. This copies its separate local password.

```sh
pbcopy < .local/unified-qa/launch-final-wp/login.txt
open -a 'Google Chrome' 'http://127.0.0.1:9714/wp-admin/post.php?post=4&action=edit'
```

The project ID is `b798c9e4396b760fabd6b3c3ad6b28815596680506fbac83`. If the local application or Apache has stopped, run the corresponding command from the project root in a dedicated Terminal. The WordPress instance is disposable. The theme ZIP can also be installed on a separate WordPress site.

```sh
ALPHABETA_STATE="$PWD/.local/unified-qa" python3 scripts/dev.py up
```

```sh
/usr/sbin/httpd -D FOREGROUND -f "$PWD/.local/unified-qa/launch-final-httpd.conf"
```

## What shipped

The existing Go gateway and project, generator, renderer and editor services still run independently. Changes build on the existing document, React Automotive recipe, visual editor and native Gutenberg exporter. The same saved document supplies hosted rendering, HTML and WordPress. XX supplied workshop media and layout references. The application uses the AlphaBeta red, charcoal and spectrum wordmark treatment. The pilot uses a forest-green and cream palette.

| Surface | Choices and behavior |
|---|---|
| Dashboard and editor | Project search and publication filters, counts, persistent Day/Night mode, stronger section selection and direct inspector links for layout, style, media and marketing settings. Full preview supports Escape. At phone width the owner can switch among outline, canvas and settings. |
| Hero | Retains recipe default, split, centered, centered overlay and immersive media. Adds a full-viewport video preset and a marketing Hero with an optional sourced review line, trust text, one or two actions, business details and partner text. The pilot omits ratings and partners. |
| Media | Single image, slideshow or MP4, replaceable poster, captions on supported media, overlay and focal controls. The library adds workshop photography and a headlamp video. JPEG/PNG replacements are normalized. Small MP4 uploads accept up to 480 KiB within the existing document limit. |
| Header | Centered navigation, grouped pills, or logo inside the group, with a separate quote action, active-page treatment, language selector and normal, sticky or overlay positioning. WordPress uses its native responsive navigation at tablet width. |
| Services | Three- or four-column image cards, a horizontal carousel with arrow controls, and a dark image grid. Card symbols include arrow, tool, wheel and spark. Cards open the corresponding service page. |
| Map | Standard, contact-and-map split, wide and dark. The shared Leaflet map uses OpenStreetMap street tiles, attribution, a marker, and a directions link. Online tiles require a connection. The existing offline regional map serves as fallback. |
| Footer | Editorial or equal columns with business summary, contact details, hours, secondary pages, a quote invitation, optional specialties and cookie preferences. |
| Export | HTML uses relative local files for uploaded media, bundled fonts, scripts, styles and photography. Native WordPress uses core headings, images, video, buttons, FAQ Details and a service Query Loop. The location block and worksheet shortcode supply the advanced interactions. |

## The Lombardia pilot

Autojolly Milano operates at Via Crescenzago 23, 20134 Milano, in Lambrate. The phone is 02 215 8466 and the VAT number is 09673240967. Published hours are Monday–Friday 08:00–12:00 and 14:00–18:00, Saturday 09:00–12:00, Sunday closed. The six service pages cover scheduled servicing, brakes, tyres, diagnostics, air conditioning and oil changes. The pilot uses illustrative workshop photography and a headlamp clip from the supplied XX collection. The people and vehicles pictured are not identified as Autojolly staff or customers. [Official business site](https://www.autojollymilano.it/) · [Map reference](https://www.tuttamilano.it/gommista-milano-38030)

The official website was used for current hours. A ministerial contract covering August 2025 through July 2027 provided additional business-identity evidence. This is the corrected source link. Public rating sources disagreed, so the published Hero contains no review score. A labeled example was tested in an unsaved draft. [MASAF contract PDF](https://www.masaf.gov.it/flex/cm/pages/ServeAttachment.php/L/IT/D/1%252Fc%252F1%252FD.87c8ef51eb5d3975e38a/P/BLOB%3AID%3D22607/E/pdf?mode=download)

The homepage includes service discovery, quote preparation, gallery, questions to ask before authorizing work, the workshop process, FAQ, location, street map and a closing contact action. Services, six details, About, Gallery, FAQ, Contact/Quote, Reviews and Accessibility have their own pages. HTML also includes privacy, cookies, terms, sitemap and a 404 document. WordPress imports the three legal pages as drafts and uses its own sitemap and 404 handling. Static canonicals and the sitemap in the delivered QA archive target local Apache. Export with the intended public base before deployment.

## Verification

All results below refer to this delivery. Revision 2 supplied the original owner upload and generation evidence. Revision 3 supplied the release artifacts, final responsive checks and native editing results. Before captures show the previous Officina Levante baseline using the same local stack. They are comparisons between two generated projects, not two revisions of the same business.

| Check | Outcome |
|---|---|
| Builds and regression | PASS. Go build and 19 Go tests, TypeScript typecheck and Vite production build. Vite reported the main bundle at roughly 788 kB before gzip and 231 kB gzip. |
| Owner workflow | PASS. Generated the project, staged and undid layout changes, uploaded a JPEG and MP4, saved, reloaded and published revision 2. Saved authored English copy and shop details, reloaded and published revision 3. Authenticated dashboard, editor, preview and public site returned HTTP 200. |
| Builder | PASS in Chrome. Search, both publication filters, Day/Night persistence, Hero presets, three- and four-column computed grids, dark grid, header and footer choices, full preview and Escape. The 768 px and 390 px editor and dashboard fit their viewport. Mobile selection opens the appropriate inspector. |
| Desktop, tablet and mobile | PASS at 1440, 768 and 390 CSS px in Chrome 158. All nine format/width combinations stayed within the viewport. Six service cards remained scrollable, and street tiles were visible inside the map. Final 768 px WordPress navigation opened and closed. |
| Hero media and language | PASS. All three Hero videos decoded at 640 × 354, played from a keyboard action and paused. Authored English heading, persistent manual selection and return to Italian worked in each output. First-visit hosted checks selected English for en-US and Italian for it-IT and en-IT. |
| HTML | PASS. Independent Apache served all 50 ZIP entries byte-for-byte. Chrome blocked AlphaBeta origins while running the HTML checks. The uploaded poster and MP4 are relative assets. Every page is free of embedded JPEG/MP4 data URLs. Checked supporting routes, sitemap, 404 and cookie preference reopening. |
| WordPress | PASS on 7.1.5 with PHP 8.3. Theme activated, 15 attachments imported, and a subscriber was denied import. Chrome inspected 17 pilot pages including drafts with no missing or invalid blocks. The native Hero shape and About heading were edited, saved, reloaded, checked on the front end and restored. |
| Ownership and existing projects | PASS. Anonymous API requests were denied. A second account received 404 on another owner's project, history and exports. Two previously published documents matched their saved baselines. The Go suite includes generator-outage isolation and rollback, revision conflicts, and project-scoped clip validation. |

## Visual evidence and files

The release folder contains 60 original Chrome PNGs, four comparison sheets, machine-readable results and both ZIPs. Current screenshots are identified by their viewport and delivery format. Before captures use the previous pilot. [Builder comparison](evidence/automotive-launch/builder-comparison.jpg) · [Hosted comparison](evidence/automotive-launch/customer-comparison.jpg) · [WordPress comparison](evidence/automotive-launch/wordpress-comparison.jpg) · [Responsive comparison](evidence/automotive-launch/responsive.jpg)

[Standalone HTML](evidence/automotive-launch/autojolly-milano-html.zip) · [Native WordPress block theme](evidence/automotive-launch/autojolly-milano-wordpress.zip) · [Exact source and delivery file inventory](evidence/automotive-launch/changed-files.txt) · [Evidence checksums](evidence/automotive-launch/SHA256SUMS)

## What remains before external launch

- Obtain the shop's approval of the copy, hours, public identity and legal notices. Decide whether to publish the legal drafts and supply an approved review source if desired.
- Confirm commercial rights for all bundled imagery and the original AlphaBeta wordmark. The supplied XX media was used as illustrative material.
- Connect the quote workflow to the intended recipient or CRM, verify consent requirements for external map tiles, and test the deployed form and public domain. The local pilot sends no requests to the business.
- Supply English for the remaining authored copy. The header switches language using the browser and manual choice. Supported section fields accept explicit English translations. Untranslated prose and service details retain their source language.
- Test with actual shop owners, assistive technology and physical devices. The browser checks establish behavior at three widths. They do not measure nontechnical usability, production performance or legal compliance.
