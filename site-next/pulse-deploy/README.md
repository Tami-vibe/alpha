# Independent Pulse release (review branch; NOT deployed)

## Boundary
This folder makes Pulse an independently deployable product **without deleting or changing the Alpha corporate website**. Neither GitHub `main`, DNS, Cloudflare nor Railway should change during implementation review.

- Public site: Cloudflare Pages, static assets + Pages Function proxy.
- API: separate Go binary on Railway with `ALPHA_API_ONLY=1`.
- User state: PostgreSQL (`pulse_accounts`, `pulse_sessions`, `pulse_limits`); retain password hashes and backups.
- Private market projection: only four source files copied into the Go image. It is not shipped in Pages.
- Existing Pulse URL `/pulse/` remains an alias; canonical entry at `/`.
- Host initially `https://pulse.ulpan.dev`, configurable for a future domain. Outbound Alpha links are omitted until `PULSE_ALPHA_ORIGIN` is explicitly configured with a verified corporate origin.

## Local release validation
From a clone of branch `feat/pulse-independent-host-20261223`:
```sh
npm ci --prefix site-next
npm run build:pulse --prefix site-next
test -f site-next/dist-pulse/index.html
test -f site-next/dist-pulse/pulse/index.html
test ! -d site-next/dist-pulse/pulse/api
test -f site-next/pulse-deploy/dist/index.html
test ! -d site-next/pulse-deploy/dist/pulse/api
cd server && go test ./... && go vet ./...
cd .. && docker build -f site-next/pulse-deploy/Dockerfile .
```
Do not use the ordinary `npm run build` publisher for a static deployment. The standalone build uses existing verified public example rows; no publisher source caches are required. The postbuild script fails closed if public output contains unexpected files.

## Cloudflare Pages project (configure only after approval)
Use the existing `Tami-vibe/alpha` repository but a **separate Pages project**.
- Production branch: dedicated approved Pulse release branch (never automatically use Alpha main).
- Root directory: `site-next/pulse-deploy`
- Framework preset: None
- Build command: `cd .. && npm ci && npm run build:pulse` (from Pages root `site-next/pulse-deploy`; Pulse-only typechecking is scoped to its own entry module)
- Build output directory: `dist`. `wrangler.toml` sets `pages_build_output_dir = "./dist"` so Pages uploads the verified copy inside this root. The dashboard value `../dist-pulse` is outside the Pages root and is not a valid Pages output directory.
- Build environment: `NODE_VERSION=24`, `PULSE_ALPHA_ORIGIN` is optional; leave unset until the real Alpha corporate URL is verified.
- Functions: `functions/api/[[path]].js`; runtime secrets `PULSE_BACKEND_URL` (full HTTPS Railway service origin, trailing slash), `PULSE_EDGE_SECRET` (at least 32 unpredictable bytes). The postbuild script also emits the same proxy as `_worker.js` in the output directory so the API route is deployed with the static assets.
- `_routes.json` ensures only `/api/*` invokes Functions; static requests are outside the Function.
- Keep staging behind the **actual Cloudflare Pages access controls**; SiteGround password protection is not inherited. A private `pages.dev` preview requires its exact HTTPS origin added temporarily to `PULSE_PUBLIC_ORIGINS` before API sessions can work there.

Cloudflare Pages Functions are outside Railway's private network. They need a **public HTTPS Railway service URL** which the Go API rejects unless the caller supplies the edge secret. Never expose or log the shared secret. The service's direct public origin should return 403 to unauthorized API requests.

## Railway API and PostgreSQL (do not provision yet)
- Build from repo root using `site-next/pulse-deploy/Dockerfile`.
- Runtime: `ALPHA_API_ONLY=1`, `PULSE_BIND_ADDR=0.0.0.0`, `PORT=8080`,
  `PULSE_PUBLIC_ORIGINS=https://pulse.ulpan.dev`, `PULSE_EDGE_SECRET=<same-secret-as-Pages>`,
  `DATABASE_URL=<private-PostgreSQL-connection-string>`.
- No catalog data or accounts should be copied to the Pages deployment.
- Use a **dedicated** PostgreSQL database, not FindMe's SQLite database or Alpha's local test database.
- Explicitly test TLS-terminating proxy cookies (Secure, HttpOnly, SameSite Strict, host-only), allowed origins, replay of unauthorized requests, CSRF, rate limits, and error responses.
- Before production, implement email ownership verification and recovery or **keep registration private/closed**. Never market login as ready until these checks pass. Public registration is blocked by default in the Go service; `PULSE_REGISTRATION_ENABLED=1` is a separately approved release gate.

**Zero-budget blocker:** Railway Free currently allows one project, three services and one volume per workspace. FindMe already occupies a Railway project/volume. Verify the user's actual Railway plan/workspace capacity **before** attempting to create an additional Pulse PostgreSQL service. Do not move/replace FindMe, upgrade billing, or create paid resources implicitly.

## Local accounts and migration
Existing development PostgreSQL is under `~/.alpha-pulse-dev`. It is not production storage. Inventory accounts only with permission and avoid copying personal test data by default. If approved to migrate accounts:
1. Stop writes and take `pg_dump --format=custom` to an encrypted, off-repository backup.
2. Restore to a separate PostgreSQL instance, verify table counts and password-hash compatibility.
3. Verify login, logout, session isolation, account deletion, backup restore and rollback.
4. Remove any temporary export and rotate credentials as appropriate.

## DNS and SSL (after private staging approval)
SiteGround DNS hosts `ulpan.dev`. Attach `pulse.ulpan.dev` as a Pages custom domain on the `pulse-ulpan` project, then replace the existing SiteGround `pulse` record with a CNAME to `pulse-ulpan.pages.dev`. The existing SiteGround subdomain/SSL/protected-website setup does **not** route or protect the separate Pages site. Cloudflare Pages issues and manages its own certificate. Do not change DNS until the separate Pages site is accepted.

## Release gate
No deployment, DNS edits, data deletion, secrets rotation, billing changes or merge before explicit approval. Final gate: real browser QA at desktop/mobile; Go, TypeScript and API tests; PostgreSQL restore drill; account security; private staging; source attributions; production rollback.
