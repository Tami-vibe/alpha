# AlphaBeta portability and conversion release

Verified on November 24, 2026 with real Chrome 158.0.8127.88. The disposable Rossi project at revision 3 has the same complete authored Website as the existing Rossi project at published revision 7. All customer-facing edits and failure simulations in this acceptance run used isolated QA state. The existing service stack uses ports 8480–8484. The QA stack uses 8580–8584.

## Open the local release

Paste into Terminal on the project Mac. The public demos open without an AlphaBeta login.

```sh
cd '/Users/panda/Alpha Digital site/AlphaBeta'
open -a 'Google Chrome' 'http://app.alphabeta.localhost:8580/'
open -a 'Google Chrome' "http://alphabeta.localhost:8580/s/$(cat .local/portability-qa/rossi-project)/"
open -a 'Google Chrome' 'http://127.0.0.1:9585/off/index.html'
open -a 'Google Chrome' 'http://127.0.0.1:9587/'
open evidence/portability
```

The QA dashboard credentials are in `.local/portability-qa/access.txt`. After signing in, open the editor directly.

```sh
open -a 'Google Chrome' "http://app.alphabeta.localhost:8580/editor/$(cat .local/portability-qa/rossi-project)"
```

The independent HTML example with local test delivery uses `http://127.0.0.1:9585/on/estimate.html`. WordPress 6.6 uses port 9589. The WordPress example with delivery disabled uses port 9588. The configured WordPress 7.1.5 estimate is at `http://127.0.0.1:9587/?page_id=6`. WordPress admin credentials are local QA fixtures, with account `admin` and passwords in each QA instance’s `login.txt`.

To serve the provided offline ZIP on another machine with Python 3, extract it into an empty directory and run `python3 -m http.server 8080 --bind 127.0.0.1` from that directory. Open `http://127.0.0.1:8080/`. To install the WordPress ZIP, upload and activate the theme, then use **Tools → AlphaBeta pages → Install site pages**. This creates Pages and attachments and selects the new Home Page as the site front page.

If the QA processes have stopped, the following runs the existing AlphaBeta state in one Terminal window.

```sh
cd '/Users/panda/Alpha Digital site/AlphaBeta'
ALPHABETA_STATE="$PWD/.local/portability-qa" python3 scripts/dev.py up
```

The static server can run in another window using `python3 -m http.server 9585 --bind 127.0.0.1 --directory .local/portability-qa/release-static` from the project root. To recreate the disposable WordPress 7.1.5 instance from the current QA export, run `ALPHABETA_STATE=.local/portability-qa WP_QA_PORT=9587 python3 scripts/wordpress-qa.py` from that same root. Playground uses temporary WordPress state for this instance.

## Implementation

The gateway owns hosts, sessions and upstream identity. Projects owns the SQLite database, revisions, publication pointers, project authorization, backup signing and the optional test-request table. Generator creates Website documents. Editor still uses the compact three-column workspace and owner-scoped draft/save operations. Renderer produces hosted HTML and both public formats. Each Go process retains its service configuration, execution limits and health endpoint.

The public projection deep-copies the document and strips hidden sections, undeclared content fields, unreferenced uploads, unused imported files and authoring metadata. It validates schema, renderer, layout, adapter and identity. Preview uses the owner’s current revision. Public display and downloads resolve the publication pointer. Composition v2 photo packages include only stock photos named by visible media or service records. The project ID in a public test endpoint is a routing identifier. Authorization comes from the project service’s private configuration and published record.

The existing Pandino-derived Automotive components, stock media, typography, editor, Go services and restricted import pipeline are reused. The WordPress adapter builds on AlphaBeta’s block serialization and the XX Page ownership concept. XX has no runtime role. The registry in `platform/ui/sections.json` is shared by the editor and output code. Go contracts, WordPress seed/import logic, request handling and private exchange are in `platform/`. The exact source inventory is in `evidence/portability/changes.txt`.

## WordPress compatibility

| Section or entity | Export and content ownership | Fresh verification |
|---|---|---|
| Hero | Group, heading, eyebrow and three Media Library Images. Theme JS switches photos and captions. | Gutenberg validated the nested blocks and saved an edit. Chrome loaded photos and switched slides. Desktop and mobile screenshots recorded. |
| Business overview | Group, heading, paragraph and image | Native edit, save and reload |
| Services on homepage and directory | Query Loop reads child service Pages, featured images, titles and excerpts | Four results. Renaming a service Page changed both lists and its detail heading. |
| Process | One editable Group per step with number, heading and body | Native edit, save and reload |
| Gallery | Individual core Images inside a Group, attachment IDs, captions and a progressive reveal control | Native edit and attachment IDs verified. HTML gallery expansion also verified in Chrome. |
| Service area | Group, heading, business address text and a telephone link when supplied | Native edit, save and reload on the Rossi fixture |
| FAQ | Core Details with editable summary and answer | Native edit and reload, disclosure opened on frontend |
| Reviews | Heading and truthful availability copy | Native edit, save and reload |
| Closing CTA | Heading, paragraph and core Button linked to the selected Page | Native edit, save and reload |
| Header and Footer | Shared template parts. Header contains core Navigation. | Edited, saved and reopened both in the actual Site Editor on WordPress 6.6 and 7.1.5. Verified frontend rendering and restored the QA edits. Shared-part edits also survived theme replacement. |
| Service detail | A child Page owns the title, excerpt, featured image and detail body | Ordinary Page edit and linked frontend checked. WordPress resolves its permalink. |
| Estimate and consent | Theme-owned functional shortcodes. The estimate uses the same HTTP contract as hosted and HTML. | Configured receipt, unconfigured notice and service prefill checked. |
| Historical documents and imported markup | Original reference and pre-composition documents retain the prior exporter. Restricted imported text maps to blocks and preserved markup to Custom HTML. | Historical hosted Automotive regression and restricted HTML import passed. Full native conversion of historical shortcode sections remains outside the verified coverage. |

Gutenberg on WordPress 6.6 and 7.1.5 parsed every Rossi homepage group without an invalid block, saved edits to all nine, and reloaded them. Both instances imported 13 Media Library attachments. Subscriber access to the importer was denied. Invalid administrator nonces returned HTTP 403 on both versions. The administrator upload-and-replace flow preserved WordPress-owned content. The installer seeds once per project-specific theme slug. Replacing a theme does not synchronize later AlphaBeta edits over WordPress owner edits.

## HTML and exchange compatibility

| Input or output | Supported behavior | Boundary |
|---|---|---|
| Generated HTML ZIP | Independent relative assets, fonts, page metadata, visible text in initial HTML, conventional page/service entry files, existing hash routes, browser Back and Forward | React supplies the interactive UI. The legacy reference’s external map tiles, outbound links and remote stock photos need internet access. |
| Imported static ZIP | Root index, flat linked HTML pages, restricted local CSS, JPEG and PNG. Simple heading-and-paragraph sections become editable. | Existing allowlists reject unsupported scripts, paths, styles and archives. Preserved regions retain markup. |
| Private project snapshot | Same-owner download, restore to a distinct unpublished ID, preserved authored Website including hidden sections and uploaded media, idempotent replay | Version 1 restores one saved snapshot on its issuing installation. It starts a new revision history. Signing-key rotation requires keeping the issuing key for old backups. |
| WordPress export | Local Pages, local media and a block theme | WordPress-side edits are owned by WordPress. Reverse synchronization is outside this release. |

## Lead delivery and acceptance

Set `SiteOrigin` and `TestSinkOrigins` on the **projects** service. Each configured key is one published project ID. Its value is a nonempty list of permitted exact origins, for example the separately hosted static site and WordPress site. Reload projects after changing this configuration and download fresh packages to pick up a newly configured destination. Preview uses the local worksheet. With the sink disabled, a previously exported enabled form reports an unconfirmed delivery if it attempts to send.

`POST /s/{project}/requests` accepts JSON with version 1, requestId, name, phone and/or email, description and affirmative consent. The project service resolves the owner from storage and commits receipt before returning `received-by-test-sink`. Exact replay is idempotent. Conflicting reuse returns 409. Invalid contact or consent returns 422. Requests are limited to 16 KiB, eight concurrent submissions per service handler and 100 stored submissions per project per rolling day. Browser adapters preserve the submission key for retries of the same filled form. A fresh page load starts a new attempt.

| Acceptance check | Result |
|---|---|
| Go build, uncached Go tests, vet, TypeScript and Vite production build | PASS. Vite reported a bundle-size warning. |
| Hosted generation, inline and contextual editing, uploads, page/section operations, undo, revision restore and publication | PASS in Chrome |
| Reference design regression | PASS. At 390, 768 and 1440 pixels, hosted HTML, independent HTML and both WordPress versions matched on 712 px Hero height, computed headline size, Outfit font and all three photo identities. No horizontal overflow occurred at those widths. The unchanged original hosted recipe also rendered its map, FAQ and full gallery. |
| Generator/editor outage | PASS. Dashboard and published Rossi opened while both QA processes were stopped. Generation and editor requests returned 503. |
| Tenant and revision isolation | PASS. Concurrent stale write rejected. A second signed-in user could not read or export the other project or restore its signed snapshot. |
| Real ZIP privacy | PASS. Hidden-section and draft-only canaries were absent from every file of both packages. The published page showed the pinned revision. |
| Project exchange | PASS. An owner restored through the dashboard, re-exported, compared Website contents and verified separate identity. Tampering and cross-owner replay were rejected. |
| Static hosting | PASS. All four service entries, directory, estimate, mobile menu, FAQ, gallery, history and local photos checked. The offline browser scenario blocked AlphaBeta hosts. |
| Lead receipts | PASS on hosted AlphaBeta, standalone HTML and WordPress. SQLite contained fixture receipts under the intended project and owner. Disabled delivery, duplicate and conflicting retries, validation and origin handling were exercised. |
| WordPress 6.6 and 7.1.5 | PASS for the Rossi checks above. Exact results and installed theme versions are in the JSON evidence. |
| Visual equivalence for every variant on both WordPress versions | PARTIAL. Reference screenshots and responsive checks cover the tested layouts. Core Navigation, Query Loop card markup and some page spacing differ from the React recipe. There is no exhaustive pixel comparison for all layouts. |

## Evidence and production boundaries

Four actual ZIPs in `evidence/portability/` cover offline and local-test HTML and WordPress. The offline project uses the same Rossi brief. The configured exports refer to the disposable project on port 8580. `SHA256SUMS` identifies the delivered packages. The authenticated sample backup remains in the private QA directory at `.local/portability-qa/wp-qa/project.json`. The JSON results and PNGs beside the ZIPs are fresh. The earlier builder screenshots remain under `evidence/automotive-builder/`. The WordPress “before” screenshot is the first native implementation in this run, before its responsive Hero correction.

The test destination is a private local SQLite register. Production delivery still needs an authorized recipient or integration, deletion and retention policy, abuse handling, monitoring and operational ownership. Project backups require the issuing installation and account. Existing managed identity, TLS deployment, database recovery, and high-availability requirements remain. WordPress/HTML export does not require a running generator or editor. Hosted publication still depends on the gateway, projects service and renderer.
