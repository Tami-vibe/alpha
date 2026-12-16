# AlphaBeta builder acceptance

The verified customer project is **Garage Aurora**, ID `6d4ba3f94feace601ca93887cdb230904009ffd81aad7cd4`. Its live site is pinned to revision 6. The structure and upload acceptance test saved an intermediate revision, then restored the approved design and published it. The original Automotive reference remains a separate project.

| Workspace | Local link |
|---|---|
| Sign-in and My Projects | [Dashboard](http://app.alphabeta.localhost:8480/) |
| Prompt and recipe selection | [Generate a website](http://app.alphabeta.localhost:8480/#create) |
| Generated project | [Owner preview](http://app.alphabeta.localhost:8480/preview/6d4ba3f94feace601ca93887cdb230904009ffd81aad7cd4/) |
| Visual editor | [Edit Garage Aurora](http://app.alphabeta.localhost:8480/editor/6d4ba3f94feace601ca93887cdb230904009ffd81aad7cd4) |
| Published website | [Garage Aurora](http://alphabeta.localhost:8480/s/6d4ba3f94feace601ca93887cdb230904009ffd81aad7cd4/) |
| Package management | [Import a ZIP and choose project exports](http://app.alphabeta.localhost:8480/#packages) |
| Imported project | [Workshop notes](http://app.alphabeta.localhost:8480/editor/57303fbe9c387ed2fc26d38afd38e2dafcc6325d32cf5d9f) |

Sign in with the local credentials in `.local/access.txt`. The public website opens anonymously. Both input projects were read-only during implementation.

## Acceptance results

| Check | Result | Observed behavior |
|---|---|---|
| Prompt → recipe → generation | PASS | Chrome submitted “Build a website for Garage Aurora in Torino offering brakes and diagnostics. Accent #174A69.” The generated workshop had its own ID, Torino address locality, two matching services, accent and service-specific imagery. Unknown phone and legal identity remained empty. A focused test rejected a florist brief. |
| Original recipe regression | PASS | Chrome matched Pandino’s reference header and hero height, headline styling, ten section anchors and three image filenames. The carousel, FAQ, gallery, service detail, estimate and mobile navigation worked. Leaflet loaded 21 tiles. |
| Visual customization | PASS | Chrome edited the hero and brake-service card inline, switched Services to three columns, applied an accent, selected a stock photo, and reopened the saved document. Additional checks applied a coordinated palette, edited the business locality, and added a catalogue service. |
| Page, section and upload controls | PASS | Chrome added and renamed a page, added and duplicated a text section, hid and moved it, removed a section and undid removal. An uploaded JPEG rendered in the hero and survived a save and reload. Page removal and restore-original were staged and verified. Restoring a historical revision created a new saved revision. |
| Responsive canvas | PASS | Chrome measured canvas widths of 1280, 768 and 390 pixels and captured all three. |
| Publication and isolation | PASS | Public content matched the saved hero. With the editor process stopped, its route returned 503 and the published site returned 200 with the edited content. Resuming the editor restored its route to 200. |
| Ownership and concurrency | PASS | Go tests rejected cross-owner reads, drafts, saves, publication and both exports. A stale base revision returned 409. A batch with an invalid image made no partial write. |
| HTML import | PASS | A two-page ZIP preserved its local CSS, PNG and relative page navigation. A simple heading-and-paragraph section became editable and saved. A linked article remained a preserved HTML region. Focused tests rejected unsupported entries, paths and missing assets. |
| Portable HTML | PASS | The downloaded ZIP ran on a separate static server. All three hero photos decoded, the saved hero rendered, and the edited brake card opened its detail page. Browser resource entries contained no AlphaBeta host. |
| WordPress | PASS | A clean local WordPress 7.1.5 instance activated the exported block theme. Gutenberg parsed 12 groups, 6 paragraphs, 15 images, 5 headings and 1 shortcode on the generated home composition. All parsed blocks were valid. The heading saved and survived reload in the editor. Applying the edited blocks to the front-page template changed the public WordPress heading. |
| Build and focused checks | PASS | The Go binary, TypeScript typecheck, Vite production build, Go vet and all seven focused Go tests passed. |

## What the product supports

Generation adapts Pandino’s deterministic workshop brief parser and Automotive service catalogue. It recognizes business names, locations, labelled business facts, service terms, an optional headline and hex accent. The original example’s ratings, opening hours, staff, service guarantees and used-car inventory are excluded from newly generated sites unless supported by their own data. Generation uses the Automotive recipe and local assets without a hosted model. Other industries and unconstrained creative briefs remain outside this release.

The editor runs on port 8484 behind the application gateway. Owner-scoped draft operations run through the projects service, and Save commits them atomically. Uploads become raster media stored with the project revision. The browser downsizes images before submission and the server decodes and re-encodes them. The document limit is 750 KiB. Supported content slots and service cards are editable. Recipe-owned internal components such as the estimate form retain their implementation. Customers can add and remove custom pages. Built-in recipe routes remain available for navigation dependencies.

The importer accepts a ZIP up to 1 MiB compressed and 500 KiB expanded, with up to 100 entries. It supports root-level UTF-8 HTML pages, local CSS and JPEG or PNG assets. Scripts, forms, arbitrary embeds, external asset links, CSS at-rules and URL functions fall outside the supported subset. An unadorned section with a plain heading and paragraph becomes native text. Other validated body regions preserve their markup and can be selected, moved or hidden. The importer does not reconstruct an arbitrary application.

HTML export includes the renderer, CSS, images, fonts and font licenses. Serve the extracted directory over HTTP. WordPress export uses XX’s native block serialization pattern and includes theme templates, page patterns, design tokens and media. The native hero carousel and gallery use a small theme script. Recipe-specific components use a clearly identified shortcode and bundled renderer. Service-detail links hand off to the bundled site. Preserved imported regions use Gutenberg’s Custom HTML block. Installing the theme leaves existing WordPress posts alone. The original estimate form continues to store leads in browser session storage.

## Reproduce the checks

Run `make build`, `make test`, then start the local stack using `python3 scripts/dev.py up`. The Chrome checks use the installed Chrome executable and temporary browser profiles. The builder check creates or reopens the dedicated acceptance project and publishes it. The structure check saves and restores revisions in that project.

```sh
node scripts/chrome-smoke.mjs --builder
node scripts/chrome-smoke.mjs --structure
node scripts/chrome-smoke.mjs --packages
```

For WordPress QA, install the official Playground CLI into the local test directory and run the isolated fixture server. Run the browser check in a second terminal.

```sh
npm install --prefix .local/wp-runner --no-audit --no-fund @wp-playground/cli@3.1.62 node@24.18.0
python3 scripts/wordpress-qa.py
# Second terminal
node scripts/chrome-smoke.mjs --wordpress
```

The WordPress QA runner uses port 9487 and a disposable installation. Only its fixture directory is mounted into WordPress. The browser check edits a QA draft and the front-page template of that disposable site.

[Screenshots and final ZIPs](.local/smoke/) · [WordPress block counts](.local/smoke/wordpress-results.json) · [Exact source-file changes](MISSION-2-FILES.txt)
