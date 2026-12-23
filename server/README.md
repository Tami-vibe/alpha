# Pulse local service

## Development with real accounts

Use Node 24, Go 1.25.5 or newer and the PostgreSQL server tools. On a Mac with Homebrew, install missing tools with `brew install go postgresql@17`. The launcher also recognizes Homebrew PostgreSQL 18. You can leave existing PostgreSQL services alone.

From a fresh repository checkout, run these commands once.

```bash
npm ci
npm ci --prefix site-next
```

Start both the website and account service with `npm run dev --prefix site-next`. Open the local address printed by Vite, normally [http://localhost:5173](http://localhost:5173). Choose **Register free** or **Log in** to use the Pulse dashboard. Press Control+C to stop Vite, Go and the local database.

The launcher starts a private PostgreSQL cluster under `~/.alpha-pulse-dev` with a generated password and a loopback-only listener. Your local accounts, preferences and saved research persist between runs. Use test credentials here. Never share this folder or include it in Git. If a tool is missing, the terminal explains how to enable account access and the public website remains available.

The launcher ignores an inherited `DATABASE_URL` by default. To use a dedicated development PostgreSQL database instead, set its `DATABASE_URL` in the shell and run `ALPHA_USE_DATABASE_URL=1 npm run dev --prefix site-next`. This initializes the Pulse tables on that database. Keep production credentials out of development.

## Local production build

The web build reads existing published data and leaves the ingestion pipeline untouched. Set `DATABASE_URL` to a dedicated local PostgreSQL database first.

```bash
npm run build:site --prefix site-next
cd server
go run .
```

The role must be able to create tables there. The service creates its tables on first start. Keep database credentials outside Git. Open [http://127.0.0.1:8080/](http://127.0.0.1:8080/). Set `PORT` to change the port. Account requests must come from this origin.

For integration tests, set `TEST_DATABASE_URL` to a disposable database allowing schema creation, then run `go test -count=1 ./...` from this directory. The account tests use a temporary schema and skip when that variable is absent.

Run the production browser checks with a fresh Playwright page and the local service running. Import `runPulseContract(page, baseURL)` from `site-next/qa/pulse-contract.mjs` and `runJourneyContract(page, baseURL)` from `site-next/qa/hero-contract.mjs`. The first creates and deletes a temporary account. Use a test database.

## Data and release plan

1. Use `build:site` to read the current checked-in release. The separate `build` command still requires the publisher’s full source caches, sidecars and preservation checks. Never publish missing or unverified inputs. A static preview alone cannot process account requests.
2. Keep the four public series and their dates allowlisted. The authenticated catalog currently projects selected US and Italian national records and Italian administrative areas with attribution and redistribution metadata. Saved city interests persist even where no data is available. The original dashboard and geographic modules remain in the repository. Do not expose the old static API.
3. Restore the private publisher inputs, validate the full release, and compare source IDs, units, counts, coverage and licenses before expanding the projection. Serve paginated geography, sector and listing queries through authenticated endpoints before reconnecting the remaining chart and map views. Add a private versioned object store only when local storage is insufficient. Restrict reads to the service and block public bucket access.
4. Before moving any users, test account recovery, revocation, backup restoration, access isolation and cache behavior on a private staging origin. Keep the previous validated snapshot for rollback.

## Independent Pulse release

See [site-next/pulse-deploy/README.md](../site-next/pulse-deploy/README.md) for the Pulse-only build, Cloudflare Pages Function, isolated Railway service, staging restrictions, DNS, backups and release gate.

The original local launcher, Alpha site and multi-page `build:site` remain unchanged. The Go service defaults to loopback. Public use requires `PULSE_BIND_ADDR=0.0.0.0`, explicit HTTPS `PULSE_PUBLIC_ORIGINS`, a long server-side `PULSE_EDGE_SECRET`, and a Pages Function that supplies the authorized origin. All direct API requests lacking the edge credential are rejected. Sessions become host-only Secure cookies at the public HTTPS origin. Production registration is disabled unless `PULSE_REGISTRATION_ENABLED=1`; enable it only after explicit security sign-off and account verification/recovery tests.

The market projection is still read from the four known private catalog files. Never publish the unfiltered snapshot directory, use the Vite dev server as the data gateway, or distribute personal account exports.
