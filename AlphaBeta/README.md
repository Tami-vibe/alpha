# AlphaBeta website builder

The HTML-only v1 review runs at [app.alphabeta.localhost:9970](http://app.alphabeta.localhost:9970/). The release record includes the Terminal commands, screenshot evidence and downloadable ZIPs. [Open the candidate instructions](COMMERCIAL-RELEASE.md)

The application runs at [app.alphabeta.localhost:8480](http://app.alphabeta.localhost:8480/). Published websites use the primary host. The reference project is titled **Automotive reference**. Open [the published Automotive site](http://alphabeta.localhost:8480/s/3c65f3f92262909fc9fa9d702fe5caa287a0544dcef8f2dd/).

The dashboard accepts an English or Italian automotive workshop brief. Confirm the Automotive recipe, generate the site, open its preview, then choose **Edit website**. Double-click a supported heading or service card in the canvas to edit inline. Save to create a revision, publish to pin it, or download standalone HTML for the saved draft or the published revision. Unzip the folder and open `index.html` directly. Project backup downloads the owner’s current saved document, including private sections. The dashboard accepts supported static HTML ZIPs and signed AlphaBeta project backups. See the [portability acceptance record](PORTABILITY.md) for the tested downloads and local commands. The [Mission 2 acceptance record](MISSION-2.md) lists the tested URLs, package formats, screenshots and remaining limits.

## FindMe Radar · Milan pilot

Run Radar from the AlphaBeta root with the existing automotive npm dependencies installed. Initialize once with `go run ./cmd/radar -init`, then start or restart with `go run ./cmd/radar`. The driver search is at `http://127.0.0.1:8098/` and provider sign-in is at `/provider`. The fixture accounts are in the private `.local/radar/accounts.txt`. SQLite retains messages, activity, handled status and sessions across restarts.

The three fixtures use real Milan-area Pulse UUIDs and public contacts. The driver map covers geolocated entries in the Pulse metropolitan Milan directory, within 30 km of the search centre. Its directory-only listings have no fixture inbox. Messages stay in that listing's fixture inbox. Postcode distances use the median location of Pulse records for the postcode. Source and per-record attribution ship at `/assets/milan.json`. The map reuses the automotive Pulse adapter, a Milan municipal outline and attributed OpenStreetMap roads.

A provider can enter the current business URL in **Your website**. Radar reads that homepage, organizes supported services into Italian copy and imports source photos. The owner can preview and publish the draft locally. The listing’s Website action then opens the generated automotive page, which records its own views. A later draft only replaces the published page after review. The Autoclub demo uses fixture account `pilot-3`.

After participation is confirmed, provision the provider's own password hash and listing binding in the private config and replace the fixture account. Set `Confirmed` for participation and `RoadsideKM` only for an agreed coverage radius. Restart after config changes. For an approved AlphaBeta publication, set the listing's `ProjectID` and `PublishedURL`. To enable destination reporting, add a unique random `ReportKey`. Keep the Pulse UUID when a theme changes. The destination server can report a page it served via `POST /reports/{listingID}/page-view` with its bearer key and JSON fields `ProjectID` and `EventID` (16–64 alphanumerics or hyphens, unique per page view). Replaying the same report counts once. Keep the key server-side. Removing the publication binding restores the Pulse website and retains the listing's CRM history.

Run `go test ./platform -run '^TestRadar'` for the pilot checks. For an HTTPS deployment set `Origin` to the external origin and proxy TLS to the loopback listener.

## Run locally

On this Mac, open the existing AutoRepair Chiavari draft in Chrome with `make builder` while the local review stack is running. The launcher signs in using the active `.local/access.txt` credentials. The local app home opens that Builder for the eight-hour session. Click **αβ** in the Builder to return to projects.

Use Go 1.27.3, Node 22.22 or compatible, npm, and Python 3. From this directory, run the following for a fresh checkout.

```sh
(cd automotive && npm ci)
make dev
```

The supplied working directory already includes the installed recipe dependencies. The launcher generates a random local password and independent service keys on first use. The access file lists the login URL and the `owner` password. On this Mac, `.local/access.txt` selects the review stack on port 9970. The separate development dashboard on port 8480 uses `.local/config/access.txt`. A fresh single-instance checkout uses `.local/access.txt` for its own dashboard. Configuration and credentials are created with mode 0600. Chrome resolves both `.localhost` hosts to loopback. Set `ALPHABETA_PORT` before the first initialization to choose another five-port range.

`make build` builds both artifacts. `make init` provisions local configuration. `python3 scripts/dev.py up` starts the built artifacts. To run one process, replace `up` with its role from the table. The supervising terminal accepts Ctrl-C. The private SQLite database and revision history live in `.local/projects/`.

## Running services

| Role | Local port | Data and API ownership |
|---|---:|---|
| Gateway | 8480 | Application shell, local identities, signed eight-hour sessions, origin validation, public host routing and caller identity. Forwards only the required headers. |
| Projects | 8481 | Sole SQLite writer. Owns project IDs, owners, idempotent creation, revision history, draft reads and the published revision pointer. Calls the generator on creation and the renderer on a website read. |
| Generator | 8482 | Stateless `POST /v1/generate`. Resolves a versioned recipe and returns its structured website. Generation is deterministic for the reference recipe. |
| Editor | 8484 | Stateless visual workspace and its browser controls. Reads and writes through the owner-scoped projects API. |
| Renderer | 8483 | Stateless `POST /v1/render`. Serializes the website portion into the trusted React bundle entry. Serves bundled assets. Has no project database or identity configuration. |

Every role has its own configuration, listener and `GET /healthz` liveness endpoint. Internal APIs require service bearer credentials. Each process admits up to 64 simultaneous application requests. Project generation has a separate six-request limit. Request bodies are bounded at 1 MiB. Dependency calls have a three-second deadline, and gateway upstream response headers have a five-second deadline. Socket reads and writes are bounded. Overload and unavailable dependencies return 503. Creation retries with the same owner and request ID reuse the committed project.

Production hostnames are `app.alphabeta.xyz` and `alphabeta.xyz`. Only the gateway belongs behind a public TLS edge. Keep private service endpoints loopback-only or use authenticated, encrypted networking across machines. Install the binary and renderer assets under `/opt/alphabeta`. Put separate root-owned configurations under `/etc/alphabeta/<role>.json`, following the field sets produced by `scripts/dev.py`. Set the two gateway origins to HTTPS, provision independent high-entropy secrets, set renderer `Dist` to the built assets and projects `DB` to `/var/lib/alphabeta-projects/projects.db`.

The systemd template in `deploy/` runs each instance independently under a dynamic user. The projects instance has a private state-directory drop-in. Each instance has a 160 MiB hard memory ceiling, one CPU quota, 64-task limit and independent restart policy. The local launcher uses a 96 MiB Go heap target and two Go execution threads. Deploy the renderer bundle before restarting its instance and retain content-hashed assets while active clients may need them. Linux service installation and production DNS/TLS remain deployment work.

CRM, email marketing and AI agents have reserved service boundaries. A future gateway route can direct each feature to its owning service using the shared identity. Subscription entitlements belong with account management. These services have no processes or databases in Mission 1.

## Document and editor API

`platform/document.go` defines the Go contract. `recipes/automotive.json` is the populated reference. A document includes the project and owner IDs, schema version, recipe and renderer IDs and versions, design tokens, shared sections, ordered pages and page sections, content slots, media references and captions, layout, behavior references, revision number and author/time history. The stock media identifiers are stable recipe asset names. Business facts, service descriptions, municipalities and FAQ content are structured data. Inner page templates and several section layouts and strings still belong to the versioned recipe. Additional renderers can consume the document and resolve those definitions from the recipe. The HTML adapter renders structured sections into semantic markup and packages their CSS, scripts, fonts and media. The renderer uses Node 22 or later for the four historical Automotive projects. Deploy the complete renderer build, including its private server-rendering entry.

Use the application origin, a valid session cookie and an exact `Origin` header on writes. JSON bodies use `Content-Type: application/json`.

| Method and path | Contract |
|---|---|
| GET /api/projects | Owner-scoped summaries with draft and publication revisions. |
| POST /api/projects | Supply `prompt`, `recipe` equal to `auto/repair/alpha@1`, and a random `requestId` of 16–64 letters, numbers or hyphens. Returns 201 for a new project and 200 for replay. |
| GET /api/projects/{id} | Current complete document and history. |
| GET /api/projects/{id}/revisions/{number} | Immutable website snapshot with history through that revision and the current publication pointer. |
| POST /api/projects/{id}/editor/draft | Validate an ordered edit batch against its base revision and return the candidate document. |
| POST /api/projects/{id}/editor/save | Commit the entire batch as one revision. An optional `restoreRevision` starts from an earlier snapshot. |
| GET /editor/{id} | Same-origin editor served by the independently deployable editor process. |
| POST /api/projects/import?name=... | Supply a supported ZIP as `application/zip`. |
| GET /api/projects/{id}/export/{format} | Download `html` for the published revision or add `?source=saved-draft` for the last saved revision. Format `project` downloads an owner-bound editable snapshot of the current revision. |
| POST /api/projects/restore | Restore a signed project snapshot in the issuing account as a separate unpublished project. |
| POST /s/{id}/requests | Public, origin-checked consented request for an explicitly enabled local test sink. |
| PATCH /api/projects/{id} | Apply one edit under a `baseRevision` precondition. Returns the new revision summary. |
| POST /api/projects/{id}/publish | Atomically pin the current revision using `{"baseRevision":1}`. Later edits remain private until published. |
| GET /preview/{id}/ | Owner-only rendered draft on the app host. |
| GET /s/{id}/ | Anonymous published revision on the primary host. Owner ID, private history and drafts are excluded from the rendering payload. |

An example editor request body is shown below.

```json
{"baseRevision":1,"operation":"text","page":"home","section":"home-hero","key":"title","value":"La tua officina"}
```

The v1 operations are `text` for existing named content slots, `layout` for a supported hero or services mode, `move` with a zero-based section destination index, `media` with a zero-based item index and key `caption` or `asset`, and `theme` for an existing color token and six-digit hex color. Asset edits accept names already referenced in the website’s section media. The API returns 401 for an absent session, 403 for a foreign write origin, 404 for inaccessible projects, 409 for stale writes and 422 for unsupported edits. Re-read the current revision before resolving a write conflict.

## Automotive provenance

Pandino's `scripts/generate-project.mjs` identifies `auto/repair/alpha`. Its `buildAlphaShowroom.ts` selects **Italian Auto Repair Website Template 01**, overlays seven approved recipe files, and stamps the `alpha-a.json` shop fixture using `makeShopTs`. AlphaBeta carries those components, the resulting shop data, all fourteen page types, the three local hero images, gallery photos, section layouts and the font files. React and Vite remain the browser renderer. The home section order, hero content, media, supported layouts, theme, service data and shared sections now come from the saved website.

The section contract adapts the ID, type, variant, layout, content slots and ordered page blocks in XX's `internal/engine/assembler.go`. The SQLite driver and dependency pins come from XX. Both source projects were used read-only. Building and serving AlphaBeta use only files inside this project and installed toolchains/dependencies.

With delivery disabled, the original form handoff saves a worksheet in session storage and emits `pandino:lead`. Storage is scoped by site path. The estimate confirmation describes local storage and offers the shop’s telephone link. With the project-specific local sink enabled, the hosted form and export adapters send a consented request to the projects service and confirm the test receipt. CRM intake, email delivery and appointment booking require a subsequent integration. Leaflet’s basemap tiles and the original stock page’s external photos require network access.

## Verification and limits

Run `make test` for the focused Go suite. Run `node scripts/chrome-smoke.mjs` against the local stack with installed Google Chrome. The smoke creates or reopens the local reference project and publishes it. To compare the visual measurements to Pandino’s built reference, pass the path to its `public/alpha` directory. To use a different Chrome installation, set `CHROME` to its executable. Desktop, mobile and dashboard screenshots are saved in `.local/smoke/`.

Mission 1 verification covered builds, type checking, concurrent edits, revision reopening from disk, cross-owner denials, spoofed identity headers, forged cookies, foreign origins, publication boundaries and generator failure. With the live generator paused, creation timed out with 503 after three seconds. The authenticated dashboard, project list, draft preview and published site all returned 200. The generator recovered and all four liveness checks returned 200.

Installed Chrome tested the desktop at 1440 × 900 and mobile at 390 × 844. The desktop header and hero dimensions, headline styling, ordered section anchors and three image filenames matched the source build. Chrome exercised slide changes, FAQ, gallery expansion, map tiles and marker, reviews, service detail, estimate handoff and local form submission, and mobile navigation. Coverage is limited to those screens, interactions and Chrome viewport sizes.

For production, the remaining work includes managed identity, account recovery, MFA, session revocation, login throttling, subscription enforcement, secret rotation, tenant storage quotas, monitoring and a tested backup/restore procedure. Published pages currently depend on the gateway, projects database and renderer. The projects service is a single-writer SQLite deployment. Geographically redundant serving and static publication can be evaluated alongside production availability requirements.

The source and configuration file inventory is in `FILES.txt`. Locally generated secrets, database files, installed packages, compiled artifacts, caches and screenshots are excluded from that inventory.
