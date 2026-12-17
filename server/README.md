# Pulse local service

Use Go 1.25.5 or newer, PostgreSQL and Node 24. Run these commands from the repository root after installing dependencies. The web build reads existing published data and leaves the ingestion pipeline untouched.

```bash
npm ci
npm ci --prefix site-next
npm run build:site --prefix site-next
cd server
go run .
```

Before running Go, set `DATABASE_URL` in your shell to a dedicated local PostgreSQL database. The role must be able to create tables there. The service creates its tables on first start. Keep database credentials outside Git. Open [http://127.0.0.1:8080/](http://127.0.0.1:8080/). Set `PORT` to change the port. Account requests must come from this origin.

For integration tests, set `TEST_DATABASE_URL` to a disposable database allowing schema creation, then run `go test -count=1 ./...` from this directory. The account tests use a temporary schema and skip when that variable is absent.

Run the production browser checks with a fresh Playwright page and the local service running. Import `runPulseContract(page, baseURL)` from `site-next/qa/pulse-contract.mjs` and `runJourneyContract(page, baseURL)` from `site-next/qa/hero-contract.mjs`. The first creates and deletes a temporary account. Use a test database.

## Data and release plan

1. Use `build:site` to read the current checked-in release. The separate `build` command still requires the publisher’s full source caches, sidecars and preservation checks. Never publish missing or unverified inputs. Standalone Vite previews intentionally omit account controls.
2. Keep the four public series and their dates allowlisted. The authenticated catalog currently projects selected US and Italian national records and Italian administrative areas with attribution and redistribution metadata. Saved city interests persist even where no data is available. The original dashboard and geographic modules remain in the repository. Do not expose the old static API.
3. Restore the private publisher inputs, validate the full release, and compare source IDs, units, counts, coverage and licenses before expanding the projection. Serve paginated geography, sector and listing queries through authenticated endpoints before reconnecting the remaining chart and map views. Add a private versioned object store only when local storage is insufficient. Restrict reads to the service and block public bucket access.
4. Before moving any users, test account recovery, revocation, backup restoration, access isolation and cache behavior on a private staging origin. Keep the previous validated snapshot for rollback.

## Deployment boundary

This service listens only on loopback. Email is a login identifier. Ownership verification and recovery are not configured. Before public release, configure the approved HTTPS origin, secure cookies at the TLS boundary and a trusted client IP policy for rate limits. Never publish the snapshot directory or use the Vite development server as a data gateway. The account API filters current responses, but cannot revoke data already distributed through public Git history or prior deployments.
